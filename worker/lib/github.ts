import type { Env } from '../env'

export async function gh(env: Env, path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'dev-portfolio-hub',
      ...(init.headers || {}),
    },
  })
  const text = await res.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  if (!res.ok) {
    const msg = json?.message || `GitHub API 错误 ${res.status}`
    const err = new Error(msg) as any
    err.status = res.status
    throw err
  }
  return json
}

export async function ghGraphQL(env: Env, query: string, variables: Record<string, any>): Promise<any> {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'dev-portfolio-hub',
    },
    body: JSON.stringify({ query, variables }),
  })
  const json: any = await res.json().catch(() => ({}))
  if (json.errors?.length) {
    throw new Error(json.errors.map((e: any) => e.message).join('; '))
  }
  if (!res.ok) throw new Error(json.message || `GitHub GraphQL 错误 ${res.status}`)
  return json.data
}
