import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { dbAll, dbFirst } from '../lib/db'
import { readSession } from '../lib/auth'

const assets = new Hono<AppEnv>()

/**
 * R2 图片统一走 Worker 代理，桶本身不公开。
 * 规则：只要被某个「公开项目」引用就允许匿名读取；否则必须登录（保护私有项目的图片）。
 */
assets.get('/*', async (c) => {
  const key = decodeURIComponent(c.req.path.replace(/^\/api\/assets\//, '').replace(/^\/+/, ''))
  if (!key || key.includes('..')) return c.json({ code: 400, message: '非法路径' }, 400)

  // 不用 SQL LIKE（D1 对长 LIKE 模式会报 pattern too complex），在 JS 里比对引用关系
  const refs = await dbAll<any>(
    c.env,
    `SELECT id, cover_image, gallery FROM projects
     WHERE visibility = 'public' AND (cover_image != '' OR gallery != '[]')`,
  )
  const needle = `/api/assets/${key}`
  const publicRef = refs.find(
    (r) => (r.cover_image && r.cover_image.includes(needle)) || (r.gallery && String(r.gallery).includes(needle)),
  )

  if (!publicRef) {
    const user = await readSession(c)
    if (!user) return c.json({ code: 401, message: '未登录' }, 401)
  }

  const obj = await c.env.BUCKET.get(key)
  if (!obj) return c.json({ code: 404, message: '文件不存在' }, 404)

  const headers = new Headers()
  headers.set('Content-Type', obj.httpMetadata?.contentType || 'application/octet-stream')
  headers.set('Content-Length', String(obj.size))
  headers.set('ETag', obj.httpEtag)
  headers.set('Cache-Control', publicRef ? 'public, max-age=31536000, immutable' : 'private, no-store')
  return new Response(obj.body, { headers })
})

export default assets
