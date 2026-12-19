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
  const { q, tech, status } = c.req.query()
  const rows = await dbAll<any>(
    c.env,
    `SELECT id, slug, name, summary, cover_image, demo_url, repo_url, tech_stack, status, pinned, stars, language, description, updated_at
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
     WHERE project_id = ? ORDER BY released_at DESC, id DESC`,
    [project.id],
  )
  return c.json({
    code: 0,
    data: {
      project: {
        ...project,
        tech_stack: parseJsonArray(project.tech_stack),
        gallery: parseJsonArray(project.gallery),
      },
      changelogs,
    },
  })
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
