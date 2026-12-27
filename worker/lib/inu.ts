import type { Env } from '../env'

/**
 * INU 账号中心 OAuth 2.0（Authorization Code + PKCE S256）。
 * 授权服务器默认 https://pass.inumc.dpdns.org，可用 INU_ORIGIN 覆盖。
 * 文档：INU 账号中心「INU 账号登录接入指南」。
 */

export const INU_DEFAULT_ORIGIN = 'https://pass.inumc.dpdns.org'
export const INU_OAUTH_COOKIE = 'dph_inu_oauth'
export const INU_OAUTH_COOKIE_PATH = '/api/auth/inu'
export const INU_OAUTH_TTL_SECONDS = 600

export interface InuConfig {
  origin: string
  clientId: string
  clientSecret: string
  redirectUri: string
  scopes: string
}

export interface InuToken {
  access_token: string
  token_type?: string
  expires_in?: number
  scope?: string
}

export interface InuProfile {
  sub: string
  name?: string
  preferred_username?: string
  inu_id?: string
  orbit?: string
  avatar_text?: string
  tier?: string
  tier_label?: string
  email?: string
  email_verified?: boolean
}

/** 是否已配置 INU 登录（Client ID + Client Secret 都存在才启用） */
export function inuEnabled(env: Env): boolean {
  return !!(env.INU_CLIENT_ID && env.INU_CLIENT_SECRET)
}

export function inuConfig(env: Env, requestUrl: string): InuConfig {
  const origin = (env.INU_ORIGIN || INU_DEFAULT_ORIGIN).replace(/\/+$/, '')
  return {
    origin,
    clientId: env.INU_CLIENT_ID || '',
    clientSecret: env.INU_CLIENT_SECRET || '',
    redirectUri: env.INU_REDIRECT_URI || `${new URL(requestUrl).origin}/api/auth/inu/callback`,
    scopes: (env.INU_SCOPES || 'profile email').trim(),
  }
}

export function base64url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeBase64url(text: string): string | null {
  try {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(b64)
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
    return new TextDecoder().decode(bytes)
  } catch {
    return null
  }
}

export function randomToken(bytes = 32): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  return base64url(buf)
}

export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest))
}

export function inuAuthorizeUrl(cfg: InuConfig, state: string, challenge: string): string {
  const url = new URL(`${cfg.origin}/oauth/authorize`)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', cfg.clientId)
  url.searchParams.set('redirect_uri', cfg.redirectUri)
  url.searchParams.set('scope', cfg.scopes)
  url.searchParams.set('state', state)
  url.searchParams.set('code_challenge', challenge)
  url.searchParams.set('code_challenge_method', 'S256')
  return url.toString()
}

/** 回调状态 Cookie：HttpOnly，600 秒有效，只发往 /api/auth/inu 路径 */
export function inuStateCookie(payload: string): string {
  return `${INU_OAUTH_COOKIE}=${encodeURIComponent(payload)}; HttpOnly; Secure; SameSite=Lax; Path=${INU_OAUTH_COOKIE_PATH}; Max-Age=${INU_OAUTH_TTL_SECONDS}`
}

export function clearInuStateCookie(): string {
  return `${INU_OAUTH_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=${INU_OAUTH_COOKIE_PATH}; Max-Age=0`
}

export interface InuExchangeResult {
  ok: boolean
  token?: InuToken
  error?: string
}

/** 用授权码 + code_verifier 换取 access_token（机密客户端附带 client_secret） */
export async function exchangeInuCode(cfg: InuConfig, code: string, verifier: string): Promise<InuExchangeResult> {
  const form = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: cfg.clientId,
    code,
    redirect_uri: cfg.redirectUri,
    code_verifier: verifier,
  })
  if (cfg.clientSecret) form.set('client_secret', cfg.clientSecret)
  try {
    const res = await fetch(`${cfg.origin}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form,
    })
    const data: any = await res.json().catch(() => ({}))
    if (!res.ok || typeof data?.access_token !== 'string' || !data.access_token) {
      return { ok: false, error: String(data?.error || `http_${res.status}`) }
    }
    return { ok: true, token: data as InuToken }
  } catch (err: any) {
    return { ok: false, error: `network_${err?.name || 'error'}` }
  }
}

export interface InuUserInfoResult {
  ok: boolean
  profile?: InuProfile
  error?: string
}

export async function fetchInuUserInfo(cfg: InuConfig, accessToken: string): Promise<InuUserInfoResult> {
  try {
    const res = await fetch(`${cfg.origin}/oauth/userinfo`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })
    const data: any = await res.json().catch(() => ({}))
    if (!res.ok || !data?.sub) return { ok: false, error: String(data?.error || `http_${res.status}`) }
    return { ok: true, profile: data as InuProfile }
  } catch (err: any) {
    return { ok: false, error: `network_${err?.name || 'error'}` }
  }
}

/** 退出登录时撤销 access_token，尽力而为，不抛异常 */
export async function revokeInuToken(env: Env, accessToken: string): Promise<boolean> {
  if (!accessToken || !env.INU_CLIENT_ID) return false
  const origin = (env.INU_ORIGIN || INU_DEFAULT_ORIGIN).replace(/\/+$/, '')
  const form = new URLSearchParams({ token: accessToken, client_id: env.INU_CLIENT_ID })
  if (env.INU_CLIENT_SECRET) form.set('client_secret', env.INU_CLIENT_SECRET)
  try {
    const res = await fetch(`${origin}/oauth/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form,
    })
    return res.ok
  } catch {
    return false
  }
}
