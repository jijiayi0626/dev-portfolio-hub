import type { Env } from '../env'

export async function cf(env: Env, path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.CF_API_TOKEN}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })
  const json: any = await res.json().catch(() => ({}))
  if (!res.ok || json.success === false) {
    let msg = (json.errors || []).map((e: any) => e.message).join('; ') || `Cloudflare API 错误 ${res.status}`
    if (/authentication|unauthorized|forbidden/i.test(msg) || res.status === 403) {
      msg += '（当前 CF_API_TOKEN 缺少对应权限，请在 Cloudflare 后台给 API Token 补上该资源的 Read/Edit 权限，或在 Worker 里更新 CF_API_TOKEN 密钥）'
    }
    throw new Error(msg)
  }
  return json.result
}

export async function cfGraphQL(env: Env, query: string, variables: Record<string, any>): Promise<any> {
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  })
  const json: any = await res.json().catch(() => ({}))
  if (json.errors?.length) throw new Error(json.errors.map((e: any) => e.message).join('; '))
  return json.data
}
