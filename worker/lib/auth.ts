import type { Context, Next } from 'hono'
import type { AppEnv, Env, SessionUser } from '../env'

export const SESSION_COOKIE = 'dph_session'
const SESSION_TTL = 60 * 60 * 24 * 7 // 7 天

export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k) out[k] = decodeURIComponent(v)
  }
  return out
}

export function getSessionId(c: Context): string | null {
  const cookies = parseCookies(c.req.header('cookie'))
  return cookies[SESSION_COOKIE] || null
}

export function sessionSetCookie(sid: string): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(sid)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL}`
}

export function sessionClearCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`
}

/** 会话在 KV 里的完整内容：用户 + 仅服务端可见的附加凭据（如 INU access_token） */
export interface SessionRecord {
  user: SessionUser
  exp: number
  /** INU 登录签发，仅用于退出时撤销，不下发给前端 */
  inu?: { accessToken: string; expiresAt?: number }
}

export interface SessionMeta {
  inu?: { accessToken: string; expiresAt?: number }
}

/** 签发一个不透明会话 id，会话内容放 KV，方便随时吊销 */
export async function createSession(env: Env, user: SessionUser, meta?: SessionMeta): Promise<string> {
  const sid = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
  const payload: SessionRecord = { user, exp: Date.now() + SESSION_TTL * 1000 }
  if (meta?.inu) payload.inu = meta.inu
  await env.KV.put(`sess:${sid}`, JSON.stringify(payload), { expirationTtl: SESSION_TTL })
  return sid
}

export async function readSessionRecord(c: Context): Promise<SessionRecord | null> {
  const sid = getSessionId(c)
  if (!sid) return null
  const raw = await c.env.KV.get(`sess:${sid}`)
  if (!raw) return null
  try {
    const data = JSON.parse(raw)
    if (!data?.exp || data.exp < Date.now() || !data?.user) return null
    return data as SessionRecord
  } catch {
    return null
  }
}

export async function readSession(c: Context): Promise<SessionUser | null> {
  const rec = await readSessionRecord(c)
  return rec?.user ?? null
}

export async function destroySession(c: Context) {
  const sid = getSessionId(c)
  if (sid) await c.env.KV.delete(`sess:${sid}`)
}

/** 常量时间字符串比较，避免密码比对被时序攻击 */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const ab = enc.encode(a)
  const bb = enc.encode(b)
  let diff = ab.length ^ bb.length
  const len = Math.max(ab.length, bb.length)
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0)
  }
  return diff === 0
}

export async function requireAuth(c: Context<AppEnv>, next: Next) {
  const user = await readSession(c)
  if (!user) {
    return c.json({ code: 401, message: '未登录或会话已过期' }, 401)
  }
  c.set('user', user)
  await next()
}

/**
 * 写操作 CSRF 兜底：跨站请求会带 Origin，若 Origin 与当前站点不一致直接拒绝。
 * 配合 SameSite=Lax Cookie 形成双重防护。
 */
export async function sameOriginGuard(c: Context<AppEnv>, next: Next) {
  const method = c.req.method
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next()
  const origin = c.req.header('origin')
  if (origin) {
    try {
      const originHost = new URL(origin).host
      const targetHost = c.req.header('host') || new URL(c.req.url).host
      if (originHost !== targetHost) {
        return c.json({ code: 403, message: '跨站请求被拒绝' }, 403)
      }
    } catch {
      return c.json({ code: 403, message: '非法来源' }, 403)
    }
  }
  await next()
}

export function getAdminEmails(env: Env): string[] {
  return (env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}
