import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { audit } from '../lib/db'
import {
  BUILTIN_JOBS,
  loadJobs,
  loadState,
  saveJobs,
  saveState,
  snapEvery,
  snapMinute,
  type CronJob,
} from '../lib/cron'
import { readCronCaches, runDueJobs } from '../lib/cron-runner'

const cronRoutes = new Hono<AppEnv>()

function publicJob(j: CronJob) {
  // 不把 secretValue 明文吐给前端，只给“是否已设置”
  const { secretValue, ...rest } = j
  return { ...rest, secretValueSet: !!secretValue, secretValueMasked: secretValue ? `${secretValue.slice(0, 3)}****${secretValue.slice(-4)}` : '' }
}

/** 调度器总览：任务列表 + 最近状态 + 结果缓存 */
cronRoutes.get('/jobs', async (c) => {
  const jobs = await loadJobs(c.env.KV)
  const state = await loadState(c.env.KV)
  const caches = await readCronCaches(c.env)
  return c.json({
    code: 0,
    data: {
      jobs: jobs.map((j) => ({ ...publicJob(j), state: state[j.id] || null })),
      builtin: BUILTIN_JOBS.map(publicJob),
      caches,
      serverTime: new Date().toISOString(),
    },
  })
})

/** 新增 / 更新外部任务回调（内置任务只能改 enabled） */
cronRoutes.put('/jobs', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const jobs = await loadJobs(c.env.KV)
  const user = c.get('user') as any
  const incoming: any[] = Array.isArray(body.jobs) ? body.jobs : body.job ? [body.job] : []
  if (!incoming.length) return c.json({ code: 400, message: '缺少任务数据' }, 400)

  for (const raw of incoming) {
    const id = String(raw.id || '').trim()
    if (!id) return c.json({ code: 400, message: '任务 id 不能为空' }, 400)
    const isBuiltin = id.startsWith('builtin:')
    const existing = jobs.find((j) => j.id === id)
    if (raw._delete) {
      if (isBuiltin) return c.json({ code: 400, message: '内置任务不能删除，只能暂停' }, 400)
      const idx = jobs.findIndex((j) => j.id === id)
      if (idx > -1) jobs.splice(idx, 1)
      continue
    }
    if (isBuiltin && !existing) return c.json({ code: 400, message: '未知的内置任务' }, 400)
    if (isBuiltin) {
      if (!existing) continue
      // 内置任务只允许改开关
      if (raw.enabled !== undefined) existing.enabled = !!raw.enabled
      continue
    }
    const next: CronJob = {
      id,
      name: String(raw.name || existing?.name || id).trim(),
      kind: raw.kind === 'health' || raw.kind === 'releases' || raw.kind === 'mcprobe' ? raw.kind : 'http',
      minute: snapMinute(Number.isFinite(Number(raw.minute)) ? Number(raw.minute) : existing?.minute ?? 0),
      every: snapEvery(raw.every === undefined ? existing?.every : raw.every),
      enabled: raw.enabled === undefined ? existing?.enabled ?? true : !!raw.enabled,
      url: String(raw.url ?? existing?.url ?? '').trim(),
      method: String(raw.method || existing?.method || 'POST').toUpperCase(),
      secretHeader: String(raw.secretHeader ?? existing?.secretHeader ?? '').trim(),
      secretValue: raw.secretValue && !String(raw.secretValue).includes('****')
        ? String(raw.secretValue).trim()
        : existing?.secretValue || '',
      note: String(raw.note ?? existing?.note ?? '').trim(),
      probeHost: String(raw.probeHost ?? existing?.probeHost ?? '').trim(),
      probePort: Number.isFinite(Number(raw.probePort ?? existing?.probePort))
        ? Number(raw.probePort ?? existing?.probePort)
        : undefined,
      probeServerId: Number(raw.probeServerId ?? existing?.probeServerId) || undefined,
    }
    if ((next.kind === 'http' || next.kind === 'mcprobe') && !/^https?:\/\//i.test(next.url)) {
      return c.json({ code: 400, message: `任务「${next.name}」的回调地址必须是 http(s) URL` }, 400)
    }
    if (next.kind === 'mcprobe') {
      if (!next.probeHost) {
        return c.json({ code: 400, message: `任务「${next.name}」需要填写要探测的 MC 服务器地址` }, 400)
      }
      next.method = 'POST'
    } else if (next.kind !== 'http') {
      next.url = ''
      next.method = ''
    }
    if (existing) Object.assign(existing, next)
    else jobs.push(next)
  }

  await saveJobs(c.env.KV, jobs)
  await audit(c.env, user?.name || 'admin', 'cron.jobs.update', 'settings', '', {
    ids: incoming.map((j) => String(j.id || '')),
  })
  const state = await loadState(c.env.KV)
  return c.json({
    code: 0,
    data: { jobs: jobs.map((j) => ({ ...publicJob(j), state: state[j.id] || null })) },
  })
})

/** 立即跑一轮当前分钟到期的任务（测试用，不会绕过调度规则） */
cronRoutes.post('/run', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const now = body.at ? new Date(String(body.at)) : new Date()
  const at = Number.isNaN(now.getTime()) ? new Date() : now
  const result = await runDueJobs(c.env, at)
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'cron.run', 'settings', '', { ran: result.ran, minute: result.minute })
  return c.json({ code: 0, data: result })
})

/** 重置任务状态（清空运行记录，不删任务） */
cronRoutes.post('/state/reset', async (c) => {
  await saveState(c.env.KV, {})
  return c.json({ code: 0, data: { ok: true } })
})

export default cronRoutes
