import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { dbAll, dbFirst, getAllSettings } from '../lib/db'

const publicRoutes = new Hono<AppEnv>()

const PUBLIC_SETTING_KEYS = [
  'site_name',
  'site_tagline',
  'site_bio',
  'site_avatar',
  'social_github',
  'social_email',
  'social_x',
  'site_footer',
]

publicRoutes.get('/site', async (c) => {
  const all = await getAllSettings(c.env)
  const settings: Record<string, string> = {}
  for (const k of PUBLIC_SETTING_KEYS) settings[k] = all[k] || ''
  return c.json({ code: 0, data: { settings, github: c.env.GITHUB_LOGIN || '' } })
})

publicRoutes.get('/projects', async (c) => {
  const { q, tech, status, category, source } = c.req.query()
  const rows = await dbAll<any>(
    c.env,
    `SELECT id, slug, name, summary, cover_image, demo_url, repo_url, tech_stack, status, pinned, stars, language, description, updated_at, upstream_repo, category
     FROM projects WHERE visibility = 'public'
     ORDER BY pinned DESC, sort_order ASC, updated_at DESC`,
  )
  let list = rows.map((r) => ({
    ...r,
    tech_stack: parseJsonArray(r.tech_stack),
    gallery_count: 0,
    excerpt: stripMarkdown(r.description || '').slice(0, 140),
  }))
  // 列表不返回完整正文，避免白白传输
  list = list.map(({ description, ...rest }) => rest)
  if (q) {
    const kw = q.toLowerCase()
    list = list.filter(
      (p) =>
        p.name?.toLowerCase().includes(kw) ||
        p.summary?.toLowerCase().includes(kw) ||
        p.tech_stack.some((t: string) => t.toLowerCase().includes(kw)),
    )
  }
  if (tech) list = list.filter((p) => p.tech_stack.includes(tech))
  if (status) list = list.filter((p) => p.status === status)
  if (category) list = list.filter((p) => p.category === category)
  if (source === 'fork') list = list.filter((p) => !!String(p.upstream_repo || '').trim())
  if (source === 'original') list = list.filter((p) => !String(p.upstream_repo || '').trim())
  return c.json({ code: 0, data: { list } })
})

publicRoutes.get('/projects/:slug', async (c) => {
  const slug = c.req.param('slug')
  // 私有项目必须在这里就被挡掉，不能只在列表里隐藏
  const project = await dbFirst<any>(
    c.env,
    `SELECT * FROM projects WHERE slug = ? AND visibility = 'public'`,
    [slug],
  )
  if (!project) return c.json({ code: 404, message: '项目不存在' }, 404)
  const changelogs = await dbAll<any>(
    c.env,
    `SELECT id, version, title, content, released_at, created_at FROM changelogs
     WHERE project_id = ? ORDER BY released_at DESC, id ASC`,
    [project.id],
  )
  // 相关项目：同分类或共享技术栈，按相似度排序取前 3 个
  const pool = await dbAll<any>(
    c.env,
    `SELECT id, slug, name, summary, cover_image, tech_stack, status, stars, language, category, upstream_repo, updated_at
     FROM projects WHERE visibility = 'public' AND id != ?
     ORDER BY updated_at DESC LIMIT 30`,
    [project.id],
  )
  const myTech: string[] = parseJsonArray(project.tech_stack)
  const scored = pool
    .map((r) => {
      const tech = parseJsonArray(r.tech_stack)
      const shared = tech.filter((t: string) => myTech.includes(t)).length
      const sameCat = project.category && r.category === project.category ? 1 : 0
      return { ...r, tech_stack: tech, score: sameCat * 2 + shared }
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || (b.stars || 0) - (a.stars || 0))
    .slice(0, 3)
    .map(({ score, ...rest }) => rest)

  return c.json({
    code: 0,
    data: {
      project: {
        ...project,
        tech_stack: myTech,
        gallery: parseJsonArray(project.gallery),
      },
      changelogs,
      related: scored,
    },
  })
})

// 公开的更新动态：只聚合公开项目的更新日志
publicRoutes.get('/changelogs', async (c) => {
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 20), 1), 100)
  const offset = Math.max(Number(c.req.query('offset') || 0), 0)
  const list = await dbAll<any>(
    c.env,
    `SELECT cl.id, cl.project_id, cl.version, cl.title, cl.content, cl.released_at,
            p.name AS project_name, p.slug AS project_slug, p.category AS project_category
     FROM changelogs cl JOIN projects p ON p.id = cl.project_id
     WHERE p.visibility = 'public'
     ORDER BY cl.released_at DESC, cl.id ASC LIMIT ? OFFSET ?`,
    [limit, offset],
  )
  const totalRow = await dbFirst<{ n: number }>(
    c.env,
    `SELECT COUNT(*) AS n FROM changelogs cl JOIN projects p ON p.id = cl.project_id WHERE p.visibility = 'public'`,
  )
  return c.json({ code: 0, data: { list, total: totalRow?.n || 0, hasMore: offset + list.length < (totalRow?.n || 0) } })
})

function parseJsonArray(raw: any): any[] {
  if (Array.isArray(raw)) return raw
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export default publicRoutes
