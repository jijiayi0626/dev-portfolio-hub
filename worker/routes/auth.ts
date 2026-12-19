import { Hono } from 'hono'
import type { AppEnv } from '../env'
import {
  createSession,
  destroySession,
  getAdminEmails,
  readSession,
  safeEqual,
  sessionClearCookie,
  sessionSetCookie,
} from '../lib/auth'
import { audit } from '../lib/db'

const auth = new Hono<AppEnv>()

/** 当前登录态 */
auth.get('/me', async (c) => {
  const user = await readSession(c)
  return c.json({ code: 0, data: { user } })
})

/** 密码登录（IMU 通行证未配置时的兜底入口） */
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

auth.post('/logout', async (c) => {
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

export default auth
