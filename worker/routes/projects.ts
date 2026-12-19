import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { audit, dbAll, dbFirst, dbRun, getAllSettings, setSetting } from '../lib/db'
import { CATEGORY_VALUES } from '../lib/meta'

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
    'SELECT * FROM changelogs WHERE project_id = ? ORDER BY released_at DESC, id ASC',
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
      (slug, name, summary, description, cover_image, gallery, demo_url, repo_url, tech_stack, status, visibility, pinned, sort_order, stars, language, category, upstream_repo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      CATEGORY_VALUES.includes(body.category) ? body.category : '',
      String(body.upstream_repo || '').trim(),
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
  if (body.category !== undefined) {
    push('category', CATEGORY_VALUES.includes(body.category) ? body.category : '')
  }
  if (body.upstream_repo !== undefined) push('upstream_repo', String(body.upstream_repo ?? '').trim())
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
  const offset = Math.max(Number(c.req.query('offset') || 0), 0)
  const action = c.req.query('action') || ''
  const where = action ? 'WHERE action = ?' : ''
  const list = await dbAll<any>(
    c.env,
    `SELECT * FROM audit_logs ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    action ? [action, limit, offset] : [limit, offset],
  )
  const totalRow = await dbFirst<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM audit_logs ${where}`, action ? [action] : [])
  const actionRows = await dbAll<{ action: string; count: number }>(
    c.env,
    'SELECT action, COUNT(*) AS count FROM audit_logs GROUP BY action ORDER BY count DESC LIMIT 40',
  )
  return c.json({ code: 0, data: { list, total: totalRow?.n || 0, actions: actionRows } })
})

// ── 概览（后台首页一次拉取）──
admin.get('/overview', async (c) => {
  const rows = await dbAll<any>(
    c.env,
    `SELECT id, slug, name, status, visibility, pinned, tech_stack, stars, cover_image, updated_at, upstream_repo, category
     FROM projects ORDER BY pinned DESC, sort_order ASC, updated_at DESC`,
  )
  const parsed = rows.map((r) => ({ ...r, tech_stack: safeArr(r.tech_stack), pinned: !!r.pinned }))

  const statusDist = STATUS_LIST.map((s) => ({ status: s, count: parsed.filter((p) => p.status === s).length }))
  const techCount = new Map<string, number>()
  parsed.forEach((p) => p.tech_stack.forEach((t: string) => techCount.set(t, (techCount.get(t) || 0) + 1)))
  const topTech = Array.from(techCount.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const logCount = await dbFirst<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM changelogs')
  const auditCount = await dbFirst<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM audit_logs')
  const recentLogs = await dbAll<any>(
    c.env,
    `SELECT cl.id, cl.project_id, cl.version, cl.title, cl.content, cl.released_at,
            p.name AS project_name, p.slug AS project_slug
     FROM changelogs cl JOIN projects p ON p.id = cl.project_id
     ORDER BY cl.released_at DESC, cl.id DESC LIMIT 5`,
  )
  const recentAudit = await dbAll<any>(c.env, 'SELECT * FROM audit_logs ORDER BY id DESC LIMIT 7')

  let assetCount = 0
  let assetBytes = 0
  try {
    const listed = await c.env.BUCKET.list({ limit: 1000 })
    const objs = listed.objects || []
    assetCount = objs.length
    assetBytes = objs.reduce((sum: number, o: any) => sum + (o.size || 0), 0)
  } catch {
    /* R2 未绑定时不影响其它统计 */
  }

  return c.json({
    code: 0,
    data: {
      stats: {
        total: parsed.length,
        public: parsed.filter((p) => p.visibility === 'public').length,
        private: parsed.filter((p) => p.visibility === 'private').length,
        pinned: parsed.filter((p) => p.pinned).length,
        changelogs: logCount?.n || 0,
        assets: assetCount,
        assetBytes,
        audit: auditCount?.n || 0,
        fork: parsed.filter((p) => String(p.upstream_repo || '').trim()).length,
      },
      statusDist,
      topTech,
      recentProjects: parsed.slice(0, 6),
      recentLogs,
      recentAudit,
    },
  })
})

// ── 全局更新日志 ──
admin.get('/changelogs', async (c) => {
  const projectId = Number(c.req.query('project_id') || 0)
  const limit = Math.min(Number(c.req.query('limit') || 100), 300)
  const where = projectId ? 'WHERE cl.project_id = ?' : ''
  const list = await dbAll<any>(
    c.env,
    `SELECT cl.*, p.name AS project_name, p.slug AS project_slug, p.visibility AS project_visibility
     FROM changelogs cl JOIN projects p ON p.id = cl.project_id
     ${where} ORDER BY cl.released_at DESC, cl.id DESC LIMIT ?`,
    projectId ? [projectId, limit] : [limit],
  )
  const totalRow = await dbFirst<{ n: number }>(
    c.env,
    `SELECT COUNT(*) AS n FROM changelogs cl ${projectId ? 'WHERE cl.project_id = ?' : ''}`,
    projectId ? [projectId] : [],
  )
  return c.json({ code: 0, data: { list, total: totalRow?.n || 0 } })
})

// ── 项目批量操作 ──
admin.post('/projects/batch', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const ids = (Array.isArray(body.ids) ? body.ids : [])
    .map(Number)
    .filter((n: number) => Number.isInteger(n) && n > 0)
    .slice(0, 100)
  if (!ids.length) return c.json({ code: 400, message: '未选择项目' }, 400)
  const action = String(body.action || '')
  const ph = ids.map(() => '?').join(',')
  const user = c.get('user') as any

  if (action === 'visibility' && VISIBILITY_LIST.includes(body.value)) {
    await dbRun(c.env, `UPDATE projects SET visibility = ?, updated_at = datetime('now') WHERE id IN (${ph})`, [
      body.value,
      ...ids,
    ])
    await audit(c.env, user?.name || 'admin', 'project.batch.visibility', 'project', ids.join(','), { value: body.value, count: ids.length })
  } else if (action === 'status' && STATUS_LIST.includes(body.value)) {
    await dbRun(c.env, `UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id IN (${ph})`, [
      body.value,
      ...ids,
    ])
    await audit(c.env, user?.name || 'admin', 'project.batch.status', 'project', ids.join(','), { value: body.value, count: ids.length })
  } else if (action === 'category') {
    const value = CATEGORY_VALUES.includes(body.value) ? body.value : ''
    await dbRun(c.env, `UPDATE projects SET category = ?, updated_at = datetime('now') WHERE id IN (${ph})`, [
      value,
      ...ids,
    ])
    await audit(c.env, user?.name || 'admin', 'project.batch.category', 'project', ids.join(','), { value, count: ids.length })
  } else if (action === 'pin' || action === 'unpin') {
    await dbRun(c.env, `UPDATE projects SET pinned = ?, updated_at = datetime('now') WHERE id IN (${ph})`, [
      action === 'pin' ? 1 : 0,
      ...ids,
    ])
    await audit(c.env, user?.name || 'admin', `project.batch.${action}`, 'project', ids.join(','), { count: ids.length })
  } else if (action === 'delete') {
    await dbRun(c.env, `DELETE FROM changelogs WHERE project_id IN (${ph})`, ids)
    await dbRun(c.env, `DELETE FROM projects WHERE id IN (${ph})`, ids)
    await audit(c.env, user?.name || 'admin', 'project.batch.delete', 'project', ids.join(','), { count: ids.length })
  } else {
    return c.json({ code: 400, message: '不支持的批量操作' }, 400)
  }
  return c.json({ code: 0, data: { affected: ids.length } })
})

// ── 媒体库（R2 资源管理）──
admin.get('/assets', async (c) => {
  const q = (c.req.query('q') || '').trim().toLowerCase()
  const cursor = c.req.query('cursor') || undefined
  const listed = await c.env.BUCKET.list({ limit: 100, cursor, include: ['httpMetadata'] })
  const projects = await dbAll<any>(c.env, 'SELECT id, name, cover_image, gallery FROM projects')

  let list = (listed.objects || []).map((o: any) => {
    const needle = `/api/assets/${o.key}`
    const refs = projects
      .filter((p) => String(p.cover_image || '').includes(needle) || String(p.gallery || '').includes(needle))
      .map((p) => ({ id: p.id, name: p.name }))
    return {
      key: o.key,
      size: o.size || 0,
      uploaded: o.uploaded || '',
      contentType: o.httpMetadata?.contentType || '',
      url: `/api/assets/${o.key}`,
      refs,
    }
  })
  if (q) {
    list = list.filter((o: any) => o.key.toLowerCase().includes(q) || o.refs.some((r: any) => r.name.toLowerCase().includes(q)))
  }
  list.sort((a: any, b: any) => String(b.uploaded).localeCompare(String(a.uploaded)))
  return c.json({
    code: 0,
    data: { list, cursor: listed.truncated ? listed.cursor : '', total: list.length },
  })
})

admin.delete('/assets/*', async (c) => {
  const key = decodeURIComponent(c.req.path.replace(/^\/api\/admin\/assets\//, '').replace(/^\/+/, ''))
  if (!key || key.includes('..')) return c.json({ code: 400, message: '非法路径' }, 400)
  const exists = await c.env.BUCKET.head(key)
  if (!exists) return c.json({ code: 404, message: '文件不存在' }, 404)
  await c.env.BUCKET.delete(key)
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'asset.delete', 'asset', key, null)
  return c.json({ code: 0, data: true })
})

export default admin
