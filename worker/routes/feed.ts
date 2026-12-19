import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { dbAll, getAllSettings } from '../lib/db'

const feed = new Hono<AppEnv>()

function esc(s: any): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function siteBase(c: any): string {
  return String(c.env.SITE_URL || new URL(c.req.url).origin).replace(/\/$/, '')
}

function rfc822(raw: string): string {
  const s = String(raw || '').trim()
  const d = new Date(s.includes('T') ? s : `${s.replace(' ', 'T')}Z`)
  return isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString()
}

/** RSS 2.0：最新更新的公开项目 + 最近的更新日志条目 */
feed.get('/rss.xml', async (c) => {
  const base = siteBase(c)
  const settings = await getAllSettings(c.env)
  const projects = await dbAll<any>(
    c.env,
    `SELECT id, slug, name, summary, updated_at FROM projects WHERE visibility = 'public'
     ORDER BY updated_at DESC LIMIT 30`,
  )
  const logs = await dbAll<any>(
    c.env,
    `SELECT c.version, c.title, c.released_at, p.slug, p.name FROM changelogs c
     JOIN projects p ON p.id = c.project_id
     WHERE p.visibility = 'public' ORDER BY c.released_at DESC, c.id ASC LIMIT 20`,
  )

  const items: string[] = []
  for (const l of logs) {
    const link = `${base}/project/${l.slug}#changelog`
    const itemTitle =
      l.title && l.version && !String(l.title).includes(l.version)
        ? `${l.name} ${l.version} · ${l.title}`
        : `${l.name} ${l.version || l.title || '发布更新'}`
    items.push(`    <item>
      <title>${esc(itemTitle)}</title>
      <link>${esc(link)}</link>
      <guid isPermaLink="false">${esc(`${base}/changelog/${l.slug}/${encodeURIComponent(l.version || String(l.released_at))}`)}</guid>
      <pubDate>${rfc822(l.released_at)}</pubDate>
      <description>${esc(`${l.name} 发布了 ${l.version || '新版本'}：${l.title || ''}`)}</description>
    </item>`)
  }
  for (const p of projects) {
    const link = `${base}/project/${p.slug}`
    items.push(`    <item>
      <title>${esc(p.name)}</title>
      <link>${esc(link)}</link>
      <guid isPermaLink="true">${esc(link)}</guid>
      <pubDate>${rfc822(p.updated_at)}</pubDate>
      <description>${esc(p.summary || '')}</description>
    </item>`)
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${esc(settings.site_name || 'Dev Portfolio')}</title>
    <link>${esc(base)}/</link>
    <description>${esc(settings.site_bio || settings.site_tagline || '')}</description>
    <language>zh-CN</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items.join('\n')}
  </channel>
</rss>`
  return c.body(xml, 200, {
    'Content-Type': 'application/rss+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=600',
  })
})

feed.get('/sitemap.xml', async (c) => {
  const base = siteBase(c)
  const projects = await dbAll<any>(
    c.env,
    `SELECT slug, updated_at FROM projects WHERE visibility = 'public' ORDER BY updated_at DESC`,
  )
  const urls = [
    `<url><loc>${esc(base)}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${esc(base)}/updates</loc><changefreq>daily</changefreq><priority>0.7</priority></url>`,
    `<url><loc>${esc(base)}/about</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`,
    ...projects.map((p) => {
      const lastmod = String(p.updated_at || '').slice(0, 10)
      return `<url><loc>${esc(`${base}/project/${p.slug}`)}</loc>${lastmod ? `<lastmod>${esc(lastmod)}</lastmod>` : ''}<changefreq>weekly</changefreq><priority>0.8</priority></url>`
    }),
  ]
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`
  return c.body(xml, 200, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=600',
  })
})

feed.get('/robots.txt', (c) => {
  const base = siteBase(c)
  return c.body(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`, 200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
  })
})

export default feed
