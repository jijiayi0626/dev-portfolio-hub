/**
 * 统一 Cron 调度器
 *
 * 账号的 Cron Trigger 有配额（每个账号 5 个），没必要每个项目各占一个：
 *  - 本 Worker 只挂一个 每 5 分钟一次的 Cron 触发器，每次触发时分派多个任务：
 *    `every` = 重复周期（分钟，5 的倍数，默认 60=每小时一次），`minute` = 周期内的偏移（5 分钟槽位）；
 *    单次 Worker 调用最多 50 个子请求（免费版），所以两个内置大任务错开槽位、不能同一轮都跑；
 *  - 所有任务（本站内置 + 外部项目回调）都登记在 KV 的 `cron:jobs` 里，由这里统一驱动；
 *  - 受克制的两个约束：单次触发最多运行 ~20s（到点不再起新任务），单任务失败不影响其他任务。
 *
 * 运行状态存 D1（`cron_state` 单行 JSON）：KV 免费版每天只有 1000 次写配额，
 * 调度器每 5 分钟写一次状态一年下来能把配额吃光（原来的 `cron:state` + 两个 `cron:last-*` 缓存
 * 每天 ~550 次写）。D1 免费版 10 万行写/天，状态读写放这里可忽略不计。
 */

import { dbFirst, dbRun } from './db'

export type CronJobKind = 'http' | 'health' | 'releases' | 'mcprobe'

export interface CronJob {
  id: string
  name: string
  kind: CronJobKind
  /** 偏移分钟（必须落在 5 分钟槽位：0/5/10/.../55）：在 `every` 周期里的第 `minute` 分触发 */
  minute: number
  /** 重复周期（分钟，5 的倍数，默认 60 即每小时一次）：`(当前分钟 - minute) % every === 0` 时触发 */
  every?: number
  enabled: boolean
  url?: string
  method?: string
  secretHeader?: string
  secretValue?: string
  note?: string
  /** mcprobe：要探测的 MC 服务器主机名 / 端口 */
  probeHost?: string
  probePort?: number
  /** mcprobe：上报时带的 server_id（不填则用 address = host:port 让监控端匹配） */
  probeServerId?: number
}

export interface JobState {
  lastRunAt?: string
  lastDurationMs?: number
  lastOk?: boolean
  lastSummary?: string
  lastError?: string
  runCount?: number
  failCount?: number
  /** 结构化摘要（health：检查数 / 异常数；releases：仓库数 / 新增数），供后台展示，不再单独写 KV 缓存 */
  lastData?: any
}

export const JOBS_KEY = 'cron:jobs'
/** 旧版状态 key：只用于首次从 KV 迁移到 D1，新代码不再写它 */
export const STATE_KEY = 'cron:state'

/** 内置任务 id（与外部项目回调 id 共用同一列表，方便统一开关） */
export const BUILTIN_JOBS: CronJob[] = [
  // 两个内置任务各查 34 / 22 个 URL，免费版单次调用限 50 个子请求，不能同一轮都跑：
  // 错开槽位（链接巡检 0/10/20/…，Releases 同步 5/15/25/…），合起来仍是每 5 分钟干一件事
  { id: 'builtin:links', name: '链接可达性巡检', kind: 'health', minute: 0, every: 10, enabled: true, note: '每 10 分钟检查公开项目的演示 / 仓库链接（与 Releases 同步错开槽位）' },
  { id: 'builtin:releases', name: 'GitHub Releases 同步', kind: 'releases', minute: 5, every: 10, enabled: true, note: '每 10 分钟同步各项目的 GitHub Release 作为更新日志（与链接巡检错开槽位）' },
  // 5 个外部任务各占一个 5 分钟槽位（每小时第 0/5/10/15/20 分各一次），互相错开、不挤在同一分钟
  { id: 'external:cf-ip-optimizer', name: 'cf-ip-optimizer', kind: 'http', minute: 0, every: 60, enabled: true, note: '原 Cron 0 16 * * *（UTC）→ 现每小时第 0 分', url: '', method: 'POST' },
  { id: 'external:cloud-mail', name: 'cloud-mail', kind: 'http', minute: 5, every: 60, enabled: true, note: '原 Cron 0 16 * * *（UTC）→ 现每小时第 5 分', url: '', method: 'POST' },
  { id: 'external:moontv-plus', name: 'moontv-plus', kind: 'http', minute: 10, every: 60, enabled: true, note: '原 Cron 0 1 * * *（UTC）→ 现每小时第 10 分', url: '', method: 'POST' },
  { id: 'external:my-blog', name: 'my-blog', kind: 'http', minute: 15, every: 60, enabled: true, note: '原 Cron 15 0 * * *（UTC）→ 现每小时第 15 分', url: '', method: 'POST' },
  { id: 'external:workbuddy-trae-checkin', name: 'workbuddy-trae-checkin', kind: 'http', minute: 20, every: 60, enabled: true, note: '原 Cron 20 2 * * *（UTC）→ 现每小时第 20 分', url: '', method: 'POST' },
]

export function normalizeJobs(raw: any): CronJob[] {
  const builtin = new Map(BUILTIN_JOBS.map((j) => [j.id, { ...j }]))
  const list: CronJob[] = []
  const seen = new Set<string>()
  if (Array.isArray(raw)) {
    for (const r of raw) {
      if (!r || !r.id) continue
      const id = String(r.id)
      if (seen.has(id)) continue
      seen.add(id)
      const base = builtin.get(id)
      const kind: CronJobKind = ['http', 'health', 'releases', 'mcprobe'].includes(r.kind) ? r.kind : base?.kind || 'http'
      list.push({
        id,
        name: String(r.name || base?.name || id),
        kind,
        minute: snapMinute(Number.isFinite(Number(r.minute)) ? Number(r.minute) : base?.minute ?? 0),
        every: snapEvery(r.every === undefined ? base?.every : r.every),
        enabled: r.enabled === undefined ? base?.enabled ?? true : !!r.enabled,
        url: String(r.url || base?.url || ''),
        method: String(r.method || base?.method || 'POST'),
        secretHeader: String(r.secretHeader ?? base?.secretHeader ?? ''),
        secretValue: String(r.secretValue ?? base?.secretValue ?? ''),
        note: String(r.note || base?.note || ''),
        probeHost: String(r.probeHost ?? base?.probeHost ?? ''),
        probePort: Number.isFinite(Number(r.probePort ?? base?.probePort))
          ? Number(r.probePort ?? base?.probePort)
          : undefined,
        probeServerId: Number(r.probeServerId ?? base?.probeServerId) || undefined,
      })
    }
  }
  // 内置任务即使不在 KV 里也要补齐（首次运行 / KV 尚未写入时）
  for (const j of builtin.values()) {
    if (!seen.has(j.id)) list.push(j)
  }
  return list
}

/** 触发器是每 5 分钟一次（*\/5 * * * *），实际触发的分钟只会是 5 的倍数；把任意分钟吸附到最近的槽位 */
export function snapMinute(m: number): number {
  const n = Number.isFinite(m) ? Math.round(m) : 0
  return ((Math.round(n / 5) * 5) % 60 + 60) % 60
}

/** 周期只支持 5 的倍数、5–60 分钟；非法值按 60（每小时）处理 */
export function snapEvery(v: any): number {
  const n = Number(v)
  if (!Number.isFinite(n) || n < 5) return 60
  return Math.min(60, Math.round(n / 5) * 5)
}

/**
 * 到期判断（`scheduledTime` 实测就是触发那一刻的分钟数，例如 16:40:37 触发 → 分钟 40）：
 *  - `every = 周期分钟数`（默认 60），`minute = 偏移槽位`
 *  - 例：minute=0,every=10 → 每小时 :00/:10/:20/... 触发；minute=15,every=60 → 每小时 :15 一次
 */
export function dueJobs(jobs: CronJob[], now: Date): CronJob[] {
  const m = now.getUTCMinutes()
  return jobs.filter((j) => {
    if (!j.enabled) return false
    const every = snapEvery(j.every)
    if (m % 5 !== 0) return false
    return ((m - snapMinute(j.minute)) % every + every) % every === 0
  })
}

export async function loadJobs(kv: any): Promise<CronJob[]> {
  let raw: any = null
  try {
    const text = await kv.get(JOBS_KEY)
    raw = text ? JSON.parse(text) : null
  } catch {
    raw = null
  }
  const jobs = normalizeJobs(raw)
  // 首次加载时把内置任务（含 5 个待收编的外部任务）写入 KV，后台才能看到并编辑
  if (!raw) {
    try {
      await kv.put(JOBS_KEY, JSON.stringify(jobs))
    } catch {
      /* 写不进去不影响本次执行 */
    }
  }
  return jobs
}

const STATE_ROW = "state"

export async function loadState(env: any): Promise<Record<string, JobState>> {
  try {
    const row = await dbFirst<{ value: string }>(env, 'SELECT value FROM cron_state WHERE id = ?', [STATE_ROW])
    if (row?.value) {
      const parsed = JSON.parse(row.value)
      return parsed && typeof parsed === 'object' ? parsed : {}
    }
    // D1 表已建、但还没有状态：把旧版存在 KV 的 cron:state 迁移过来（只发生一次）
    const legacy = await env.KV.get(STATE_KEY).catch(() => null)
    if (legacy) {
      const state = JSON.parse(legacy) || {}
      await saveState(env, state)
      return state
    }
    return {}
  } catch {
    // cron_state 表还没建（迁移未执行）：退回旧版 KV，行为不变
    try {
      const text = await env.KV.get(STATE_KEY)
      return text ? JSON.parse(text) : {}
    } catch {
      return {}
    }
  }
}

export async function saveState(env: any, state: Record<string, JobState>) {
  const json = JSON.stringify(state)
  try {
    await dbRun(
      env,
      "INSERT INTO cron_state (id, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
      [STATE_ROW, json],
    )
  } catch {
    // 表还没建：退回 KV 写入，保证调度记录不丢
    try {
      await env.KV.put(STATE_KEY, json)
    } catch {
      /* ignore */
    }
  }
}

export async function saveJobs(kv: any, jobs: CronJob[]) {
  await kv.put(JOBS_KEY, JSON.stringify(jobs))
}
