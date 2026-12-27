import { Hono } from 'hono'
import type { AppEnv } from '../env'
import {
  createSession,
  destroySession,
  getAdminEmails,
  parseCookies,
  readSession,
  readSessionRecord,
  safeEqual,
  sessionClearCookie,
  sessionSetCookie,
} from '../lib/auth'
import {
  INU_OAUTH_COOKIE,
  INU_OAUTH_TTL_SECONDS,
  base64url,
  clearInuStateCookie,
  decodeBase64url,
  exchangeInuCode,
  fetchInuUserInfo,
  inuAuthorizeUrl,
  inuConfig,
  inuEnabled,
  inuStateCookie,
  pkceChallenge,
  randomToken,
  revokeInuToken,
} from '../lib/inu'
import { audit } from '../lib/db'

const auth = new Hono<AppEnv>()

/** 当前登录态 */
auth.get('/me', async (c) => {
  const user = await readSession(c)
  return c.json({ code: 0, data: { user } })
})

/** 密码登录（OAuth 未配置时的兜底入口） */
auth.post('/login', async (c) => {
  const body = await c.req.json<{ password?: string }>().catch(() => ({}) as any)
  const password = String(body.password || '')
  const expected = c.env.ADMIN_PASSWORD || ''
  if (!expected) {
    return c.json({ code: 500, message: '服务端未设置 ADMIN_PASSWORD，无法登录' }, 500)
  }
  if (!password || !safeEqual(password, expected)) {
    return c.json({ code: 401, message: '密码不正确' }, 401)
  }
  const user = { sub: 'local-admin', name: c.env.GITHUB_LOGIN || 'admin', email: getAdminEmails(c.env)[0] || '', provider: 'password' as const }
  const sid = await createSession(c.env, user)
  c.header('Set-Cookie', sessionSetCookie(sid))
  await audit(c.env, user.name, 'auth.login', 'user', user.sub, { provider: 'password' })
  return c.json({ code: 0, data: { user } })
})

/**
 * 退出登录：先撤销 INU access_token（尽力而为），再销毁本地会话。
 * 撤销失败不影响退出，避免用户被卡在已登录状态。
 */
auth.post('/logout', async (c) => {
  const rec = await readSessionRecord(c)
  if (rec?.inu?.accessToken) {
    await revokeInuToken(c.env, rec.inu.accessToken).catch(() => false)
  }
  await destroySession(c)
  c.header('Set-Cookie', sessionClearCookie())
  return c.json({ code: 0, data: true })
})

/** IMU 通行证是否已配置（前端据此显示 OAuth 登录按钮） */
auth.get('/imu/enabled', (c) => {
  return c.json({ code: 0, data: { enabled: !!(c.env.IMU_CLIENT_ID && c.env.IMU_AUTH_URL && c.env.IMU_TOKEN_URL && c.env.IMU_USERINFO_URL) } })
})

/** 发起 IMU OAuth2 授权码流程 */
auth.get('/imu/start', async (c) => {
  const { IMU_CLIENT_ID, IMU_AUTH_URL, IMU_TOKEN_URL, IMU_USERINFO_URL } = c.env
  if (!(IMU_CLIENT_ID && IMU_AUTH_URL && IMU_TOKEN_URL && IMU_USERINFO_URL)) {
    return c.json({ code: 501, message: 'IMU 通行证尚未配置，请使用密码登录' }, 501)
  }
  const state = crypto.randomUUID().replace(/-/g, '')
  await c.env.KV.put(`oauth:state:${state}`, '1', { expirationTtl: 600 })
  const redirectUri = c.env.IMU_REDIRECT_URI || `${new URL(c.req.url).origin}/api/auth/imu/callback`
  const url = new URL(IMU_AUTH_URL)
  url.searchParams.set('client_id', IMU_CLIENT_ID)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', c.env.IMU_SCOPE || 'openid profile email')
  url.searchParams.set('state', state)
  return c.redirect(url.toString(), 302)
})

/** IMU OAuth2 回调：code 换 token → 拉用户信息 → 白名单校验 → 建会话 */
auth.get('/imu/callback', async (c) => {
  const { code, state, error } = c.req.query()
  const fail = (msg: string) => c.redirect(`/login?error=${encodeURIComponent(msg)}`, 302)
  if (error) return fail(`IMU 返回错误：${error}`)
  if (!code || !state) return fail('缺少 code 或 state')
  const stateOk = await c.env.KV.get(`oauth:state:${state}`)
  if (!stateOk) return fail('登录状态已过期，请重试')
  await c.env.KV.delete(`oauth:state:${state}`)

  try {
    const redirectUri = c.env.IMU_REDIRECT_URI || `${new URL(c.req.url).origin}/api/auth/imu/callback`
    const tokenRes = await fetch(c.env.IMU_TOKEN_URL!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: c.env.IMU_CLIENT_ID!,
        client_secret: c.env.IMU_CLIENT_SECRET || '',
        redirect_uri: redirectUri,
      }),
    })
    const tokenText = await tokenRes.text()
    let tokenJson: any = {}
    try {
      tokenJson = JSON.parse(tokenText)
    } catch {
      /* 某些实现返回 urlencoded，简单兜底解析 */
      const params = new URLSearchParams(tokenText)
      tokenJson = Object.fromEntries(params.entries())
    }
    const accessToken = tokenJson.access_token
    if (!tokenRes.ok || !accessToken) return fail('换取访问令牌失败')

    const infoRes = await fetch(c.env.IMU_USERINFO_URL!, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })
    const info: any = await infoRes.json().catch(() => ({}))
    if (!infoRes.ok) return fail('获取用户信息失败')

    const email = String(info.email || info.mail || '').toLowerCase()
    const sub = String(info.sub || info.id || email || info.preferred_username || '')
    const allow = getAdminEmails(c.env)
    if (allow.length && !allow.includes(email)) {
      return fail('该账号不在管理员白名单内')
    }
    if (!allow.length && !email) {
      return fail('未配置 ADMIN_EMAILS 白名单，已拒绝登录')
    }

    const user = {
      sub,
      name: String(info.name || info.nickname || info.preferred_username || email || 'admin'),
      email,
      avatar: String(info.picture || info.avatar || ''),
      provider: 'imu' as const,
    }
    const sid = await createSession(c.env, user)
    c.header('Set-Cookie', sessionSetCookie(sid))
    await audit(c.env, user.name, 'auth.login', 'user', sub, { provider: 'imu' })
    return c.redirect('/admin', 302)
  } catch (err: any) {
    return fail(`IMU 登录异常：${err?.message || 'unknown'}`)
  }
})

/* ────────────────────────── INU 账号中心 OAuth 2.0 ────────────────────────── */

/** INU 账号登录是否已配置（前端据此显示「使用 INU 账号登录」按钮） */
auth.get('/inu/enabled', (c) => {
  return c.json({ code: 0, data: { enabled: inuEnabled(c.env) } })
})

/**
 * 发起 INU 授权：生成 state + PKCE(verifier/challenge)，
 * 把 state/verifier 放进 HttpOnly Cookie（仅 /api/auth/inu 路径可读），随后 302 到授权页。
 */
auth.get('/inu/start', async (c) => {
  if (!inuEnabled(c.env)) {
    return c.redirect(`/login?error=${encodeURIComponent('INU 账号登录尚未配置')}`, 302)
  }
  const cfg = inuConfig(c.env, c.req.url)
  const state = randomToken(32)
  const verifier = randomToken(48)
  const challenge = await pkceChallenge(verifier)
  const payload = base64url(new TextEncoder().encode(JSON.stringify({ state, verifier, at: Date.now() })))
  c.header('Set-Cookie', inuStateCookie(payload))
  return c.redirect(inuAuthorizeUrl(cfg, state, challenge), 302)
})

/**
 * INU 回调：校验 state + Cookie 一次一用 → code+verifier 换 token → userinfo → 白名单 → 建会话。
 * 任何一步失败都清掉 state Cookie 并带友好提示回到登录页，不把 code / token / 堆栈暴露到页面。
 */
auth.get('/inu/callback', async (c) => {
  const cfg = inuConfig(c.env, c.req.url)
  const fail = (msg: string) => {
    c.header('Set-Cookie', clearInuStateCookie())
    return c.redirect(`/login?error=${encodeURIComponent(msg)}`, 302)
  }

  const { code, state, error } = c.req.query()
  const raw = parseCookies(c.req.header('cookie'))[INU_OAUTH_COOKIE]
  let saved: { state?: string; verifier?: string; at?: number } | null = null
  if (raw) {
    const text = decodeBase64url(raw)
    if (text) {
      try {
        saved = JSON.parse(text)
      } catch {
        saved = null
      }
    }
  }
  const fresh = !!saved && typeof saved.at === 'number' && Date.now() - saved.at <= INU_OAUTH_TTL_SECONDS * 1000

  if (error) {
    const msg =
      error === 'access_denied'
        ? '已取消 INU 账号登录'
        : error === 'invalid_scope'
          ? 'INU 授权范围配置有误，请联系站点管理员'
          : error === 'invalid_client'
            ? 'INU 应用配置有误，请联系站点管理员'
            : 'INU 登录未完成，请重试'
    console.warn('[inu] authorize error:', error)
    return fail(msg)
  }
  if (!saved?.state || !saved.verifier || !fresh || !state || !safeEqual(String(state), String(saved.state))) {
    console.warn('[inu] state check failed')
    return fail('登录校验失败，请重新登录')
  }
  if (!code) return fail('INU 未返回授权码，请重试')

  const exchanged = await exchangeInuCode(cfg, code, saved.verifier)
  if (!exchanged.ok) {
    console.warn('[inu] token exchange failed:', exchanged.error)
    const msg =
      exchanged.error === 'invalid_grant'
        ? '授权已过期或已使用，请重新登录'
        : exchanged.error === 'invalid_client'
          ? 'INU 应用配置有误，请联系站点管理员'
          : 'INU 登录暂时不可用，请稍后重试'
    return fail(msg)
  }

  const info = await fetchInuUserInfo(cfg, exchanged.token.access_token)
  if (!info.ok) {
    console.warn('[inu] userinfo failed:', info.error)
    return fail('无法读取 INU 用户资料，请重试')
  }
  const profile = info.profile
  const sub = String(profile.sub)
  // 邮箱只有 email_verified 为 true 才可信
  const verifiedEmail = profile.email_verified === true ? String(profile.email || '').trim().toLowerCase() : ''
  const allowEmails = getAdminEmails(c.env)
  const allowSubs = (c.env.INU_ALLOWED_SUBS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const allowed = (!!verifiedEmail && allowEmails.includes(verifiedEmail)) || allowSubs.includes(sub)
  if (!allowed) {
    console.warn('[inu] login rejected, sub not in whitelist:', sub)
    await audit(c.env, String(profile.name || profile.preferred_username || sub), 'auth.login.denied', 'user', sub, {
      provider: 'inu',
      emailVerified: !!verifiedEmail,
    })
    return fail(`该 INU 账号（${sub}）不在管理员白名单内`)
  }

  const user = {
    sub,
    name: String(profile.name || profile.preferred_username || verifiedEmail || 'admin'),
    email: verifiedEmail,
    avatar: '',
    provider: 'inu' as const,
  }
  // 防会话固定：先销毁浏览器上可能存在的旧会话，再签发全新 session id
  await destroySession(c)
  const ttl = Number(exchanged.token.expires_in) > 0 ? Number(exchanged.token.expires_in) : 3600
  const sid = await createSession(c.env, user, {
    inu: { accessToken: exchanged.token.access_token, expiresAt: Date.now() + ttl * 1000 },
  })
  c.header('Set-Cookie', clearInuStateCookie(), { append: true })
  c.header('Set-Cookie', sessionSetCookie(sid), { append: true })
  await audit(c.env, user.name, 'auth.login', 'user', sub, {
    provider: 'inu',
    tier: String(profile.tier_label || profile.tier || ''),
  })
  return c.redirect('/admin', 302)
})

export default auth
