/**
 * 巡检用到的共享函数：链接探测（供 ops 路由与统一 Cron 调度器共用）。
 */

export interface ProbeResult {
  status: number
  ok: boolean
  ms: number
  error: string
  /** 403 / 429 往往是被站点反爬策略拦截，不直接当成失效 */
  maybeBlocked?: boolean
}

export async function probeUrl(url: string): Promise<ProbeResult> {
  const started = Date.now()
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; DevPortfolioHealthCheck/1.0)',
        accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(8000),
    })
    try {
      await res.body?.cancel()
    } catch {
      /* 丢弃正文即可 */
    }
    return {
      status: res.status,
      ok: res.status < 400,
      ms: Date.now() - started,
      error: '',
      maybeBlocked: res.status === 403 || res.status === 429,
    }
  } catch (e: any) {
    return {
      status: 0,
      ok: false,
      ms: Date.now() - started,
      error: e?.name === 'TimeoutError' ? '请求超时' : e?.message || '无法访问',
    }
  }
}

export interface HealthLinkTarget {
  project_id: number
  slug: string
  name: string
  kind: 'demo' | 'repo'
  url: string
}

export function collectHealthTargets(projects: any[], limit = 36): { targets: HealthLinkTarget[]; truncated: boolean } {
  const targets: HealthLinkTarget[] = []
  const seen = new Set<string>()
  for (const p of projects) {
    for (const kind of ['demo', 'repo'] as const) {
      const url = String(p[kind === 'demo' ? 'demo_url' : 'repo_url'] || '').trim()
      if (!/^https?:\/\//i.test(url)) continue
      const dedupeKey = `${p.id}:${kind}:${url}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      targets.push({ project_id: p.id, slug: p.slug, name: p.name, kind, url })
      if (targets.length >= limit) return { targets, truncated: true }
    }
  }
  return { targets, truncated: false }
}

/** 并发 4 个 worker 探测，返回结果按“失败优先、再按项目 id”排序 */
export async function probeTargets(targets: HealthLinkTarget[]) {
  const queue = [...targets]
  const results: any[] = []
  async function worker() {
    for (;;) {
      const item = queue.shift()
      if (!item) return
      const r = await probeUrl(item.url)
      results.push({ ...item, ...r })
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, Math.max(queue.length, 1)) }, () => worker()))
  results.sort((a, b) => Number(a.ok) - Number(b.ok) || a.project_id - b.project_id)
  return results
}
