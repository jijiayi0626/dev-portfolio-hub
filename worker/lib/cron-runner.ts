/**
 * 统一 Cron 调度器（worker 侧执行逻辑）
 *
 * 架构：本 Worker 只挂一个 `*\/5 * * * *` 的 Cron Trigger（每个 Cloudflare 账号 5 个 Cron 配额，
 * 在这里当“一个统一入口”用）。每次触发时：
 *  1. 读取 KV `cron:jobs` 里的任务清单（内置任务 + 外部项目回调）；
 *  2. 按 `scheduledTime` 的 UTC 分钟挑出这一分钟该跑的任务（触发器 `*\/5` 只会落在 0/5/10/.../55）：
 *     - `every: true`（本站巡检 health、GitHub Releases 同步 releases）：每次触发都跑，即每 5 分钟一次
 *     - 外部 `http`：跨项目回调，`minute` 是 5 的倍数，每小时的第 `minute` 分触发一次
 *  3. 逐个执行、记录耗时与结果到 KV `cron:state`，单任务失败不影响其他任务。
 */

import { dbAll } from './db'
import { collectHealthTargets, probeTargets } from './health'
import { syncReleasesForProject } from '../routes/github'
import { dueJobs, loadJobs, loadState, saveState, type CronJob, type JobState } from './cron'
import { probeMinecraftJava } from './mc-probe'

export const HEALTH_CACHE_KEY = 'cron:last-health'
export const RELEASES_CACHE_KEY = 'cron:last-releases'

function nowIso() {
  return new Date().toISOString()
}

function clip(text: string, n: number) {
  const s = String(text || '').replace(/\s+/g, ' ').trim()
  return s.length > n ? s.slice(0, n) + '…' : s
}

async function runHealthJob(env: any): Promise<{ ok: boolean; summary: string }> {
  const projects = await dbAll<any>(
    env,
    `SELECT id, slug, name, demo_url, repo_url FROM projects WHERE visibility = 'public' ORDER BY id ASC`,
  )
  const { targets, truncated } = collectHealthTargets(projects, 36)
  const results = await probeTargets(targets)
  const failing = results.filter((r) => !r.ok).length
  const payload = {
    checkedAt: nowIso(),
    checked: results.length,
    failing,
    truncated,
    results,
  }
  await env.KV.put(HEALTH_CACHE_KEY, JSON.stringify(payload), { expirationTtl: 600 })
  if (failing) {
    const bad = results.filter((r) => !r.ok).slice(0, 5)
    return { ok: false, summary: `检查 ${results.length} 个链接，${failing} 个异常（${bad.map((b) => `${b.name} ${b.status || b.error}`).join('、')}）` }
  }
  return { ok: true, summary: `检查 ${results.length} 个链接，全部可达` }
}

async function runReleasesJob(env: any): Promise<{ ok: boolean; summary: string }> {
  const projects = await dbAll<any>(env, "SELECT id, slug, repo_url FROM projects WHERE repo_url LIKE '%github.com/%'")
  let inserted = 0
  let skipped = 0
  const failures: { slug: string; error: string }[] = []
  for (const p of projects) {
    try {
      const r = await syncReleasesForProject(env, p)
      inserted += r.inserted
      skipped += r.skipped
    } catch (e: any) {
      failures.push({ slug: p.slug, error: clip(e?.message || String(e), 120) })
    }
  }
  const failed = failures.length
  const payload = { checkedAt: nowIso(), projects: projects.length, inserted, skipped, failed, failures: failures.slice(0, 10) }
  await env.KV.put(RELEASES_CACHE_KEY, JSON.stringify(payload), { expirationTtl: 600 })
  return {
    ok: failed === 0,
    summary: `同步 ${projects.length} 个仓库：新增 ${inserted}，跳过 ${skipped}${failed ? `，失败 ${failed}（${failures.slice(0, 3).map((f) => `${f.slug} ${f.error}`).join('；')}）` : ''}`,
  }
}

async function runHttpJob(job: CronJob): Promise<{ ok: boolean; summary: string }> {
  if (!job.url) return { ok: false, summary: '未配置回调地址，跳过' }
  try {
    const headers: Record<string, string> = { 'user-agent': 'DevPortfolioCron/1.0' }
    if (job.secretHeader) headers[job.secretHeader] = job.secretValue || ''
    const res = await fetch(job.url, {
      method: job.method || 'POST',
      headers,
      signal: AbortSignal.timeout(15000),
    })
    const text = await res.text().catch(() => '')
    return {
      ok: res.ok,
      summary: `HTTP ${res.status}${text ? ` · ${clip(text, 120)}` : ''}`,
    }
  } catch (e: any) {
    return { ok: false, summary: `请求失败：${e?.message || e}` }
  }
}

/**
 * mcprobe：探测 MC 服务器（Java SLP），把在线状态 / 人数 / 版本 / 延迟上报给外部监控。
 * job.url = 上报地址（ingest），secretHeader/secretValue = 鉴权 Header（如 X-Monitor-Token）。
 * 探测失败（连不上 / 超时）按 offline 上报，与监控端自带探测一致。
 */
async function runMcProbeJob(job: CronJob): Promise<{ ok: boolean; summary: string }> {
  if (!job.url) return { ok: false, summary: '未配置上报地址，跳过' }
  const host = String(job.probeHost || '').trim()
  if (!host) return { ok: false, summary: '未配置服务器地址，跳过' }
  const port = Number(job.probePort) || 25565

  const probe = await probeMinecraftJava(host, port, 5500)
  const target: Record<string, unknown> = job.probeServerId
    ? { server_id: job.probeServerId }
    : { address: port === 25565 ? host : `${host}:${port}` }
  const body = probe ? { ...target, ...probe } : { ...target, status: 'offline' }

  try {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'user-agent': 'DevPortfolioCron/1.0',
    }
    if (job.secretHeader) headers[job.secretHeader] = job.secretValue || ''
    const res = await fetch(job.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    })
    const text = await res.text().catch(() => '')
    const stateText = probe
      ? `online ${probe.players_online}/${probe.max_players}${probe.version ? ` · ${probe.version}` : ''} · ${probe.latency_ms}ms`
      : '探测失败 → offline'
    return {
      ok: res.ok,
      summary: `HTTP ${res.status} · ${stateText}${text ? ` · ${clip(text, 80)}` : ''}`,
    }
  } catch (e: any) {
    return { ok: false, summary: `上报失败：${e?.message || e}` }
  }
}

export async function runDueJobs(env: any, now = new Date()) {
  const jobs = await loadJobs(env.KV)
  const state = await loadState(env.KV)
  const due = dueJobs(jobs, now)
  const startedAt = Date.now()
  const MAX_RUNTIME_MS = 20000
  const results: { id: string; name: string; ok: boolean; ms: number; summary: string }[] = []

  for (const job of due) {
    if (Date.now() - startedAt > MAX_RUNTIME_MS) break
    const t0 = Date.now()
    let outcome: { ok: boolean; summary: string }
    try {
      if (job.kind === 'health') outcome = await runHealthJob(env)
      else if (job.kind === 'releases') outcome = await runReleasesJob(env)
      else if (job.kind === 'mcprobe') outcome = await runMcProbeJob(job)
      else outcome = await runHttpJob(job)
    } catch (e: any) {
      outcome = { ok: false, summary: `执行异常：${e?.message || e}` }
    }
    const ms = Date.now() - t0
    const prev: JobState = state[job.id] || {}
    state[job.id] = {
      lastRunAt: nowIso(),
      lastDurationMs: ms,
      lastOk: outcome.ok,
      lastSummary: outcome.summary,
      lastError: outcome.ok ? '' : outcome.summary,
      runCount: (prev.runCount || 0) + 1,
      failCount: (prev.failCount || 0) + (outcome.ok ? 0 : 1),
    }
    results.push({ id: job.id, name: job.name, ok: outcome.ok, ms, summary: outcome.summary })
  }

  if (results.length) await saveState(env.KV, state)
  return {
    at: nowIso(),
    minute: now.getUTCMinutes(),
    due: due.length,
    ran: results.length,
    results,
  }
}

/** 读取最近一次缓存结果（后台轮询展示用） */
export async function readCronCaches(env: any) {
  let lastHealth: any = null
  let lastReleases: any = null
  try {
    const t = await env.KV.get(HEALTH_CACHE_KEY)
    if (t) lastHealth = JSON.parse(t)
  } catch {
    lastHealth = null
  }
  try {
    const t = await env.KV.get(RELEASES_CACHE_KEY)
    if (t) lastReleases = JSON.parse(t)
  } catch {
    lastReleases = null
  }
  return { lastHealth, lastReleases }
}
