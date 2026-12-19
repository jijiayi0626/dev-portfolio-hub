import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { cf, cfGraphQL } from '../lib/cf'
import { audit } from '../lib/db'

const cfRoutes = new Hono<AppEnv>()
const acc = (c: any) => c.env.CF_ACCOUNT_ID

cfRoutes.get('/overview', async (c) => {
  const accountId = acc(c)
  const results: any = { accountId }

  const safe = async (fn: () => Promise<any>, fallback: any = null) => {
    try {
      return await fn()
    } catch (e: any) {
      return fallback
    }
  }

  const [account, scripts, pages, d1, kv, r2, zones] = await Promise.all([
    safe(() => cf(c.env, `/accounts/${accountId}`)),
    safe(() => cf(c.env, `/accounts/${accountId}/workers/scripts`), []),
    safe(() => cf(c.env, `/accounts/${accountId}/pages/projects`), []),
    safe(() => cf(c.env, `/accounts/${accountId}/d1/database`), []),
    safe(() => cf(c.env, `/accounts/${accountId}/storage/kv/namespaces`), []),
    safe(() => cf(c.env, `/accounts/${accountId}/r2/buckets`), { buckets: [] }),
    safe(() => cf(c.env, `/zones?per_page=50`), []),
  ])

  results.account = account ? { id: account.id, name: account.name, type: account.type } : null
  results.counts = {
    workers: Array.isArray(scripts) ? scripts.length : 0,
    pages: Array.isArray(pages) ? pages.length : 0,
    d1: Array.isArray(d1) ? d1.length : 0,
    kv: Array.isArray(kv) ? kv.length : 0,
    r2: r2?.buckets?.length || 0,
    zones: Array.isArray(zones) ? zones.length : 0,
  }

  // 最近 7 天 Workers 请求量（分析接口免费套餐可能不可用，失败则返回 null）
  const to = new Date()
  const from = new Date(Date.now() - 6 * 24 * 3600 * 1000)
  const fmt = (d: Date) => d.toISOString().slice(0, 10)
  results.usage = await safe(async () => {
    const data = await cfGraphQL(
      c.env,
      `query($account:String!, $from:Date!, $to:Date!){
        viewer{ accounts(filter:{accountTag:$account}){
          workersInvocationsAdaptive(limit:1000, filter:{date_geq:$from, date_leq:$to}){
            sum{ requests errors }
            dimensions{ date }
          }
        }}
      }`,
      { account: accountId, from: fmt(from), to: fmt(to) },
    )
    const groups = data?.viewer?.accounts?.[0]?.workersInvocationsAdaptive || []
    const byDate: Record<string, { requests: number; errors: number }> = {}
    for (const g of groups) {
      const d = g.dimensions?.date || ''
      if (!byDate[d]) byDate[d] = { requests: 0, errors: 0 }
      byDate[d].requests += g.sum?.requests || 0
      byDate[d].errors += g.sum?.errors || 0
    }
    return {
      from: fmt(from),
      to: fmt(to),
      totalRequests: Object.values(byDate).reduce((s, x) => s + x.requests, 0),
      totalErrors: Object.values(byDate).reduce((s, x) => s + x.errors, 0),
      daily: Object.entries(byDate)
        .map(([date, v]) => ({ date, ...v }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    }
  }, null)

  return c.json({ code: 0, data: results })
})

cfRoutes.get('/workers', async (c) => {
  const accountId = acc(c)
  const scripts = await cf(c.env, `/accounts/${accountId}/workers/scripts`)
  const list = (scripts || []).map((s: any) => ({
    id: s.id,
    tag: s.tag,
    modified_on: s.modified_on,
    created_on: s.created_on,
    etag: s.etag,
  }))
  return c.json({ code: 0, data: { list, subdomain: 'mr-jijiayi' } })
})

cfRoutes.get('/pages', async (c) => {
  const accountId = acc(c)
  const projects = await cf(c.env, `/accounts/${accountId}/pages/projects?per_page=50`)
  const list = (projects || []).map((p: any) => ({
    name: p.name,
    subdomain: p.subdomain,
    domains: p.domains || [],
    production_branch: p.production_branch,
    latest_deployment: p.latest_deployment
      ? {
          id: p.latest_deployment.id,
          environment: p.latest_deployment.environment,
          status: p.latest_deployment.latest_stage?.status || '',
          stage: p.latest_deployment.latest_stage?.name || '',
          created_on: p.latest_deployment.created_on,
          url: p.latest_deployment.url,
        }
      : null,
  }))
  return c.json({ code: 0, data: { list } })
})

cfRoutes.get('/d1', async (c) => {
  const accountId = acc(c)
  const dbs = await cf(c.env, `/accounts/${accountId}/d1/database?per_page=50`)
  return c.json({ code: 0, data: { list: dbs || [] } })
})

cfRoutes.get('/kv', async (c) => {
  const accountId = acc(c)
  const ns = await cf(c.env, `/accounts/${accountId}/storage/kv/namespaces?per_page=50`)
  return c.json({ code: 0, data: { list: ns || [] } })
})

cfRoutes.get('/r2', async (c) => {
  const accountId = acc(c)
  const data = await cf(c.env, `/accounts/${accountId}/r2/buckets`)
  return c.json({ code: 0, data: { list: data?.buckets || [] } })
})

cfRoutes.get('/zones', async (c) => {
  const zones = await cf(c.env, `/zones?per_page=50`)
  return c.json({
    code: 0,
    data: {
      list: (zones || []).map((z: any) => ({
        id: z.id,
        name: z.name,
        status: z.status,
        plan: z.plan?.name,
        created_on: z.created_on,
        name_servers: z.name_servers,
      })),
    },
  })
})

cfRoutes.get('/zones/:zoneId/dns', async (c) => {
  const zoneId = c.req.param('zoneId')
  const records = await cf(c.env, `/zones/${zoneId}/dns_records?per_page=100`)
  return c.json({
    code: 0,
    data: {
      list: (records || []).map((r: any) => ({
        id: r.id,
        type: r.type,
        name: r.name,
        content: r.content,
        ttl: r.ttl,
        proxied: r.proxied,
        proxiable: r.proxiable,
        priority: r.priority,
        modified_on: r.modified_on,
      })),
    },
  })
})

cfRoutes.post('/zones/:zoneId/dns', async (c) => {
  const zoneId = c.req.param('zoneId')
  const body = await c.req.json<any>().catch(() => ({}))
  const user = c.get('user') as any
  if (!body.type || !body.name || body.content === undefined) {
    return c.json({ code: 400, message: 'type / name / content 必填' }, 400)
  }
  const payload: any = {
    type: String(body.type).toUpperCase(),
    name: String(body.name),
    content: String(body.content),
    ttl: Number(body.ttl) || 1,
    proxied: !!body.proxied,
  }
  if (body.priority !== undefined) payload.priority = Number(body.priority)
  const rec = await cf(c.env, `/zones/${zoneId}/dns_records`, { method: 'POST', body: JSON.stringify(payload) })
  await audit(c.env, user?.name || 'admin', 'dns.create', 'zone', zoneId, { name: payload.name, type: payload.type })
  return c.json({ code: 0, data: { record: rec } })
})

cfRoutes.delete('/zones/:zoneId/dns/:recordId', async (c) => {
  const { zoneId, recordId } = c.req.param()
  const user = c.get('user') as any
  await cf(c.env, `/zones/${zoneId}/dns_records/${recordId}`, { method: 'DELETE' })
  await audit(c.env, user?.name || 'admin', 'dns.delete', 'zone', zoneId, { recordId })
  return c.json({ code: 0, data: true })
})

export default cfRoutes
