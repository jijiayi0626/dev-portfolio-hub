import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { audit, dbAll, dbFirst } from '../lib/db'

const admin = new Hono<AppEnv>()

function parseArr(raw: any): string[] {
  if (Array.isArray(raw)) return raw
  try {
    const v = JSON.parse(raw || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

const RULES: {
  key: string
  label: string
  hint: string
  level: 'warn' | 'info'
  test: (p: any, hasLog: boolean) => boolean
}[] = [
  {
    key: 'no_cover',
    label: '缺少封面图',
    hint: '前台卡片会显示占位底纹，建议上传一张 16:10 截图',
    level: 'warn',
    test: (p) => !String(p.cover_image || '').trim(),
  },
  {
    key: 'thin_summary',
    label: '简介过短',
    hint: '一句话简介至少 10 个字，方便访客在列表里快速判断',
    level: 'warn',
    test: (p) => String(p.summary || '').trim().length < 10,
  },
  {
    key: 'thin_description',
    label: '缺少详细介绍',
    hint: '正文建议写清「做什么 / 技术选型 / 为什么做」，少于 60 字会被标记',
    level: 'warn',
    test: (p) => String(p.description || '').trim().length < 60,
  },
  {
    key: 'no_tech',
    label: '未填写技术栈',
    hint: '技术栈会用于前台标签与相关项目推荐',
    level: 'warn',
    test: (p) => parseArr(p.tech_stack).length === 0,
  },
  {
    key: 'no_repo',
    label: '缺少仓库链接',
    hint: '开源项目应指向 GitHub 仓库，方便访客查看源码',
    level: 'info',
    test: (p) => !String(p.repo_url || '').trim(),
  },
  {
    key: 'no_demo',
    label: '缺少在线地址',
    hint: '已部署的项目建议填写可访问的演示地址',
    level: 'info',
    test: (p) => !String(p.demo_url || '').trim(),
  },
  {
    key: 'no_changelog',
    label: '没有更新日志',
    hint: '可以在更新日志页手动添加，或在 GitHub 管理里同步 Releases',
    level: 'info',
    test: (_p, hasLog) => !hasLog,
  },
]

/** 项目巡检：找出信息不完整或可优化的公开项目 */
admin.get('/health', async (c) => {
  const projects = await dbAll<any>(
    c.env,
    `SELECT id, slug, name, summary, description, cover_image, demo_url, repo_url, tech_stack, category, updated_at,
            visibility, upstream_repo
     FROM projects WHERE visibility = 'public' ORDER BY pinned DESC, sort_order ASC, id ASC`,
  )
  const logRows = await dbAll<any>(c.env, 'SELECT project_id, COUNT(*) AS n FROM changelogs GROUP BY project_id')
  const logMap = new Map<number, number>(logRows.map((r: any) => [r.project_id, r.n]))

  const perProject = projects.map((p) => {
    const issues: string[] = []
    for (const rule of RULES) {
      if (rule.test(p, (logMap.get(p.id) || 0) > 0)) issues.push(rule.key)
    }
    const weight = issues.reduce((sum, key) => {
      const rule = RULES.find((r) => r.key === key)
      return sum + (rule?.level === 'warn' ? 10 : 3)
    }, 0)
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      score: Math.max(0, 100 - weight),
      issues,
      hasCover: !!String(p.cover_image || '').trim(),
      demo_url: p.demo_url || '',
      repo_url: p.repo_url || '',
    }
  })

  const issueGroups = RULES.map((rule) => {
    const affected = perProject.filter((p) => p.issues.includes(rule.key))
    return {
      key: rule.key,
      label: rule.label,
      hint: rule.hint,
      level: rule.level,
      count: affected.length,
      projects: affected.map((p) => ({ id: p.id, slug: p.slug, name: p.name })),
    }
  }).filter((g) => g.count > 0)

  const totalWarnings = perProject.reduce(
    (sum, p) => sum + p.issues.filter((k) => RULES.find((r) => r.key === k)?.level === 'warn').length,
    0,
  )
  const totalInfos = perProject.reduce(
    (sum, p) => sum + p.issues.filter((k) => RULES.find((r) => r.key === k)?.level === 'info').length,
    0,
  )
  const avgScore = perProject.length
    ? Math.round(perProject.reduce((s, p) => s + p.score, 0) / perProject.length)
    : 100

  return c.json({
    code: 0,
    data: {
      total: perProject.length,
      avgScore,
      totalWarnings,
      totalInfos,
      issueGroups,
      perProject: perProject.sort((a, b) => a.score - b.score || a.id - b.id),
    },
  })
})

async function probe(url: string) {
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

/** 批量检测公开项目的演示链接与仓库链接是否可达（最多 36 个地址，并发 4） */
admin.post('/health/links', async (c) => {
  const projects = await dbAll<any>(
    c.env,
    `SELECT id, slug, name, demo_url, repo_url FROM projects WHERE visibility = 'public' ORDER BY id ASC`,
  )
  const targets: { project_id: number; slug: string; name: string; kind: 'demo' | 'repo'; url: string }[] = []
  const seen = new Set<string>()
  for (const p of projects) {
    for (const kind of ['demo', 'repo'] as const) {
      const url = String(p[kind === 'demo' ? 'demo_url' : 'repo_url'] || '').trim()
      if (!/^https?:\/\//i.test(url)) continue
      const dedupeKey = `${p.id}:${kind}:${url}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      targets.push({ project_id: p.id, slug: p.slug, name: p.name, kind, url })
      if (targets.length >= 36) break
    }
    if (targets.length >= 36) break
  }

  const results: any[] = []
  const queue = [...targets]
  async function worker() {
    for (;;) {
      const item = queue.shift()
      if (!item) return
      const r = await probe(item.url)
      results.push({ ...item, ...r })
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, () => worker()))
  results.sort((a, b) => Number(a.ok) - Number(b.ok) || a.project_id - b.project_id)

  const user = c.get('user') as any
  const failing = results.filter((r) => !r.ok).length
  await audit(c.env, user?.name || 'admin', 'health.checkLinks', 'project', 'all', {
    checked: results.length,
    failing,
  })
  return c.json({
    code: 0,
    data: {
      checked: results.length,
      failing,
      truncated: targets.length >= 36,
      results,
      checkedAt: new Date().toISOString(),
    },
  })
})

/** 数据备份导出：项目、更新日志与站点公开设置（不含 AI Key 等敏感项） */
admin.get('/export', async (c) => {
  const projects = await dbAll<any>(c.env, 'SELECT * FROM projects ORDER BY id ASC')
  const changelogs = await dbAll<any>(c.env, 'SELECT * FROM changelogs ORDER BY project_id ASC, released_at DESC, id ASC')
  const settings = await dbAll<any>(
    c.env,
    `SELECT key, value FROM settings WHERE key LIKE 'site_%' OR key LIKE 'social_%' ORDER BY key ASC`,
  )
  const logMap = new Map<number, any[]>()
  for (const log of changelogs) {
    if (!logMap.has(log.project_id)) logMap.set(log.project_id, [])
    logMap.get(log.project_id)!.push(log)
  }
  const data = {
    version: 1,
    exported_at: new Date().toISOString(),
    site: Object.fromEntries(settings.map((s: any) => [s.key, s.value])),
    projects: projects.map((p) => ({
      slug: p.slug,
      name: p.name,
      summary: p.summary,
      description: p.description,
      cover_image: p.cover_image,
      gallery: parseArr(p.gallery),
      demo_url: p.demo_url,
      repo_url: p.repo_url,
      upstream_repo: p.upstream_repo || '',
      category: p.category || '',
      tech_stack: parseArr(p.tech_stack),
      status: p.status,
      visibility: p.visibility,
      pinned: p.pinned,
      sort_order: p.sort_order,
      stars: p.stars,
      language: p.language,
      changelogs: (logMap.get(p.id) || []).map((l) => ({
        version: l.version,
        title: l.title,
        content: l.content,
        released_at: l.released_at,
      })),
    })),
  }
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'data.export', 'project', 'all', {
    projects: data.projects.length,
    changelogs: changelogs.length,
  })
  const stamp = new Date().toISOString().slice(0, 10)
  c.header('Content-Disposition', `attachment; filename="dev-portfolio-backup-${stamp}.json"`)
  return c.json(data)
})

export default admin
