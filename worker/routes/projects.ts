import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { audit, dbAll, dbFirst, dbRun, getAllSettings, setSetting } from '../lib/db'

const admin = new Hono<AppEnv>()

const STATUS_LIST = ['active', 'maintaining', 'archived', 'experiment']
const VISIBILITY_LIST = ['public', 'private']

function toArrayInput(v: any): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean)
  if (typeof v === 'string') {
    return v
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
  }
  return []
}

function slugify(input: string): string {
  const s = (input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || `project-${Date.now().toString(36)}`
}

async function ensureUniqueSlug(env: any, slug: string, excludeId?: number): Promise<string> {
  let candidate = slug
  let i = 2
  for (;;) {
    const row = await dbFirst<{ id: number }>(env, 'SELECT id FROM projects WHERE slug = ?', [candidate])
    if (!row || row.id === excludeId) return candidate
    candidate = `${slug}-${i++}`
  }
}

function rowToProject(r: any) {
  return {
    ...r,
    pinned: !!r.pinned,
    tech_stack: safeArr(r.tech_stack),
    gallery: safeArr(r.gallery),
  }
}

function safeArr(raw: any): string[] {
  if (Array.isArray(raw)) return raw
  try {
    const v = JSON.parse(raw || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

admin.get('/projects', async (c) => {
  const q = (c.req.query('q') || '').toLowerCase()
  const scope = c.req.query('visibility')
  let rows = await dbAll<any>(c.env, 'SELECT * FROM projects ORDER BY pinned DESC, sort_order ASC, updated_at DESC')
  if (scope && VISIBILITY_LIST.includes(scope)) rows = rows.filter((r) => r.visibility === scope)
  if (q) rows = rows.filter((r) => `${r.name} ${r.slug} ${r.summary}`.toLowerCase().includes(q))
  const list = rows.map(rowToProject)
  return c.json({
    code: 0,
    data: {
      list,
      stats: {
        total: list.length,
        public: list.filter((p) => p.visibility === 'public').length,
        private: list.filter((p) => p.visibility === 'private').length,
        pinned: list.filter((p) => p.pinned).length,
      },
    },
  })
})

admin.get('/projects/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const project = await dbFirst<any>(c.env, 'SELECT * FROM projects WHERE id = ?', [id])
  if (!project) return c.json({ code: 404, message: '项目不存在' }, 404)
  const changelogs = await dbAll<any>(
    c.env,
    'SELECT * FROM changelogs WHERE project_id = ? ORDER BY released_at DESC, id DESC',
    [id],
  )
  return c.json({ code: 0, data: { project: rowToProject(project), changelogs } })
})

admin.post('/projects', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const user = c.get('user') as any
  const name = String(body.name || '').trim()
  if (!name) return c.json({ code: 400, message: '项目名称必填' }, 400)

  const slugBase = body.slug ? slugify(String(body.slug)) : slugify(name)
  const slug = await ensureUniqueSlug(c.env, slugBase)
  const status = STATUS_LIST.includes(body.status) ? body.status : 'active'
  const visibility = VISIBILITY_LIST.includes(body.visibility) ? body.visibility : 'public'

  const res = await dbRun(
    c.env,
    `INSERT INTO projects
      (slug, name, summary, description, cover_image, gallery, demo_url, repo_url, tech_stack, status, visibility, pinned, sort_order, stars, language)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      slug,
      name,
      String(body.summary || ''),
      String(body.description || ''),
      String(body.cover_image || ''),
      JSON.stringify(toArrayInput(body.gallery || [])),
      String(body.demo_url || ''),
      String(body.repo_url || ''),
      JSON.stringify(toArrayInput(body.tech_stack || [])),
      status,
      visibility,
      body.pinned ? 1 : 0,
      Number(body.sort_order || 0),
      Number(body.stars || 0),
      String(body.language || ''),
    ],
  )
  const id = res.meta?.last_row_id
  const created = await dbFirst<any>(c.env, 'SELECT * FROM projects WHERE id = ?', [id])
  await audit(c.env, user?.name || 'admin', 'project.create', 'project', id, { name, visibility })
  return c.json({ code: 0, data: { project: rowToProject(created) } })
})

admin.put('/projects/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const user = c.get('user') as any
  const existing = await dbFirst<any>(c.env, 'SELECT * FROM projects WHERE id = ?', [id])
  if (!existing) return c.json({ code: 404, message: '项目不存在' }, 404)
  const body = await c.req.json<any>().catch(() => ({}))

  const sets: string[] = []
  const params: any[] = []
  const push = (col: string, val: any) => {
    sets.push(`${col} = ?`)
    params.push(val)
  }

  if (body.name !== undefined) {
    const name = String(body.name).trim()
    if (!name) return c.json({ code: 400, message: '项目名称不能为空' }, 400)
    push('name', name)
  }
  if (body.slug !== undefined) {
    const slug = await ensureUniqueSlug(c.env, slugify(String(body.slug)), id)
    push('slug', slug)
  }
  for (const col of ['summary', 'description', 'cover_image', 'demo_url', 'repo_url', 'language']) {
    if (body[col] !== undefined) push(col, String(body[col] ?? ''))
  }
  if (body.gallery !== undefined) push('gallery', JSON.stringify(toArrayInput(body.gallery)))
  if (body.tech_stack !== undefined) push('tech_stack', JSON.stringify(toArrayInput(body.tech_stack)))
  if (body.status !== undefined && STATUS_LIST.includes(body.status)) push('status', body.status)
  if (body.visibility !== undefined && VISIBILITY_LIST.includes(body.visibility)) push('visibility', body.visibility)
  if (body.pinned !== undefined) push('pinned', body.pinned ? 1 : 0)
  if (body.sort_order !== undefined) push('sort_order', Number(body.sort_order) || 0)
  if (body.stars !== undefined) push('stars', Number(body.stars) || 0)

  if (!sets.length) return c.json({ code: 400, message: '没有可更新的字段' }, 400)
  sets.push(`updated_at = datetime('now')`)
  params.push(id)
  await dbRun(c.env, `UPDATE projects SET ${sets.join(', ')} WHERE id = ?`, params)
  const updated = await dbFirst<any>(c.env, 'SELECT * FROM projects WHERE id = ?', [id])
  await audit(c.env, user?.name || 'admin', 'project.update', 'project', id, { fields: Object.keys(body) })
  return c.json({ code: 0, data: { project: rowToProject(updated) } })
})

admin.delete('/projects/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const user = c.get('user') as any
  const existing = await dbFirst<any>(c.env, 'SELECT * FROM projects WHERE id = ?', [id])
  if (!existing) return c.json({ code: 404, message: '项目不存在' }, 404)
  await dbRun(c.env, 'DELETE FROM changelogs WHERE project_id = ?', [id])
  await dbRun(c.env, 'DELETE FROM projects WHERE id = ?', [id])
  await audit(c.env, user?.name || 'admin', 'project.delete', 'project', id, { name: existing.name })
  return c.json({ code: 0, data: true })
})

// ── 更新日志 ──
admin.post('/projects/:id/changelogs', async (c) => {
  const id = Number(c.req.param('id'))
  const body = await c.req.json<any>().catch(() => ({}))
  const existing = await dbFirst<any>(c.env, 'SELECT id FROM projects WHERE id = ?', [id])
  if (!existing) return c.json({ code: 404, message: '项目不存在' }, 404)
  const version = String(body.version || '').trim()
  const title = String(body.title || '').trim()
  if (!version && !title) return c.json({ code: 400, message: '版本号或标题至少填一个' }, 400)
  const res = await dbRun(
    c.env,
    'INSERT INTO changelogs (project_id, version, title, content, released_at) VALUES (?, ?, ?, ?, ?)',
    [id, version, title, String(body.content || ''), String(body.released_at || new Date().toISOString().slice(0, 10))],
  )
  const log = await dbFirst<any>(c.env, 'SELECT * FROM changelogs WHERE id = ?', [res.meta?.last_row_id])
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'changelog.create', 'project', id, { version, title })
  return c.json({ code: 0, data: { changelog: log } })
})

admin.delete('/changelogs/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const log = await dbFirst<any>(c.env, 'SELECT * FROM changelogs WHERE id = ?', [id])
  if (!log) return c.json({ code: 404, message: '记录不存在' }, 404)
  await dbRun(c.env, 'DELETE FROM changelogs WHERE id = ?', [id])
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'changelog.delete', 'project', log.project_id, { version: log.version })
  return c.json({ code: 0, data: true })
})

// ── 图片上传（R2）──
admin.post('/upload', async (c) => {
  const form = await c.req.parseBody()
  const file = form['file']
  if (!(file instanceof File)) return c.json({ code: 400, message: '缺少文件字段 file' }, 400)
  if (!file.type.startsWith('image/')) return c.json({ code: 400, message: '只允许上传图片' }, 400)
  if (file.size > 5 * 1024 * 1024) return c.json({ code: 400, message: '图片不能超过 5MB' }, 400)
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || 'png'
  const key = `projects/${crypto.randomUUID()}.${ext}`
  await c.env.BUCKET.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type, cacheControl: 'public, max-age=31536000, immutable' },
  })
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'asset.upload', 'asset', key, { size: file.size, type: file.type })
  return c.json({ code: 0, data: { key, url: `/api/assets/${key}` } })
})

// ── 站点设置 ──
const SITE_KEYS = [
  'site_name',
  'site_tagline',
  'site_bio',
  'site_avatar',
  'social_github',
  'social_email',
  'social_x',
  'site_footer',
]

admin.get('/settings', async (c) => {
  const all = await getAllSettings(c.env)
  return c.json({ code: 0, data: { settings: all } })
})

admin.put('/settings', async (c) => {
  const body = await c.req.json<Record<string, string>>().catch(() => ({}) as any)
  const user = c.get('user') as any
  const updated: string[] = []
  for (const key of SITE_KEYS) {
    if (body[key] !== undefined) {
      await setSetting(c.env, key, String(body[key] ?? ''))
      updated.push(key)
    }
  }
  await audit(c.env, user?.name || 'admin', 'settings.update', 'settings', '', { keys: updated })
  const all = await getAllSettings(c.env)
  return c.json({ code: 0, data: { settings: all } })
})

admin.get('/audit', async (c) => {
  const limit = Math.min(Number(c.req.query('limit') || 50), 200)
  const rows = await dbAll<any>(c.env, 'SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?', [limit])
  return c.json({ code: 0, data: { list: rows } })
})

export default admin
