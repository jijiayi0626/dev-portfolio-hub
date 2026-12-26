/**
 * 统一 Cron 调度器
 *
 * 账号的 Cron Trigger 有配额（每个账号 5 个），没必要每个项目各占一个：
 *  - 本 Worker 只挂一个 每 5 分钟一次的 Cron 触发器，每次触发时分派多个任务（`every` 每 5 分钟一次，
 *    其余 `minute` 落在 0/5/.../55 槽位的小时级任务各占一个槽位）；
 *  - 所有任务（本站内置 + 外部项目回调）都登记在 KV 的 `cron:jobs` 里，由这里统一驱动；
 *  - 受克制的两个约束：单次触发最多运行 ~20s（到点不再起新任务），单任务失败不影响其他任务。
 */

export type CronJobKind = 'http' | 'health' | 'releases'

export interface CronJob {
  id: string
  name: string
  kind: CronJobKind
  /** 每小时第 X 分钟（必须落在 5 分钟槽位：0/5/10/.../55）；`every` 为 true 时忽略 */
  minute: number
  /** 每次 5 分钟触发都运行（本站每 5 分钟的巡检 / 同步）；false 时按 `minute` 每小时触发一次 */
  every?: boolean
  enabled: boolean
  url?: string
  method?: string
  secretHeader?: string
  secretValue?: string
  note?: string
}

export interface JobState {
  lastRunAt?: string
  lastDurationMs?: number
  lastOk?: boolean
  lastSummary?: string
  lastError?: string
  runCount?: number
  failCount?: number
}

export const JOBS_KEY = 'cron:jobs'
export const STATE_KEY = 'cron:state'
export const LAST_HEALTH_KEY = 'cron:last-health'

/** 内置任务 id（与外部项目回调 id 共用同一列表，方便统一开关） */
export const BUILTIN_JOBS: CronJob[] = [
  { id: 'builtin:links', name: '链接可达性巡检', kind: 'health', minute: 0, every: true, enabled: true, note: '每 5 分钟检查公开项目的演示 / 仓库链接' },
  { id: 'builtin:releases', name: 'GitHub Releases 同步', kind: 'releases', minute: 0, every: true, enabled: true, note: '每 5 分钟同步一次各项目的 GitHub Release 作为更新日志' },
  // 5 个外部任务各占一个 5 分钟槽位（每小时第 0/5/10/15/20 分各一次），互相错开、不挤在同一分钟
  { id: 'external:cf-ip-optimizer', name: 'cf-ip-optimizer', kind: 'http', minute: 0, enabled: true, note: '原 Cron 0 16 * * *（UTC）→ 现每小时第 0 分', url: '', method: 'POST' },
  { id: 'external:cloud-mail', name: 'cloud-mail', kind: 'http', minute: 5, enabled: true, note: '原 Cron 0 16 * * *（UTC）→ 现每小时第 5 分', url: '', method: 'POST' },
  { id: 'external:moontv-plus', name: 'moontv-plus', kind: 'http', minute: 10, enabled: true, note: '原 Cron 0 1 * * *（UTC）→ 现每小时第 10 分', url: '', method: 'POST' },
  { id: 'external:my-blog', name: 'my-blog', kind: 'http', minute: 15, enabled: true, note: '原 Cron 15 0 * * *（UTC）→ 现每小时第 15 分', url: '', method: 'POST' },
  { id: 'external:workbuddy-trae-checkin', name: 'workbuddy-trae-checkin', kind: 'http', minute: 20, enabled: true, note: '原 Cron 20 2 * * *（UTC）→ 现每小时第 20 分', url: '', method: 'POST' },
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
      const kind: CronJobKind = ['http', 'health', 'releases'].includes(r.kind) ? r.kind : base?.kind || 'http'
      list.push({
        id,
        name: String(r.name || base?.name || id),
        kind,
        minute: snapMinute(Number.isFinite(Number(r.minute)) ? Number(r.minute) : base?.minute ?? 0),
        every: r.every === undefined ? base?.every ?? false : !!r.every,
        enabled: r.enabled === undefined ? base?.enabled ?? true : !!r.enabled,
        url: String(r.url || base?.url || ''),
        method: String(r.method || base?.method || 'POST'),
        secretHeader: String(r.secretHeader ?? base?.secretHeader ?? ''),
        secretValue: String(r.secretValue ?? base?.secretValue ?? ''),
        note: String(r.note || base?.note || ''),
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

/**
 * 到期判断（`scheduledTime` 实测就是触发那一刻的分钟数，例如 16:40:37 触发 → 分钟 40）：
 *  - `every: true`：每次触发都跑（本站每 5 分钟的巡检 / 同步）
 *  - 否则：`minute === 当前分钟`，即每小时的第 minute 分被触发器命中的那一次
 */
export function dueJobs(jobs: CronJob[], now: Date): CronJob[] {
  const minute = now.getUTCMinutes()
  return jobs.filter((j) => j.enabled && (j.every || snapMinute(j.minute) === minute))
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

export async function loadState(kv: any): Promise<Record<string, JobState>> {
  try {
    const text = await kv.get(STATE_KEY)
    return text ? JSON.parse(text) : {}
  } catch {
    return {}
  }
}

export async function saveState(kv: any, state: Record<string, JobState>) {
  try {
    await kv.put(STATE_KEY, JSON.stringify(state))
  } catch {
    /* ignore */
  }
}

export async function saveJobs(kv: any, jobs: CronJob[]) {
  await kv.put(JOBS_KEY, JSON.stringify(jobs))
}
