<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Clock, Play, Plus, RefreshCw, Save, Trash2, RotateCcw, CheckCircle2, XCircle, PauseCircle, ExternalLink } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { toast, toastError } from '../../lib/toast'

type JobState = {
  lastRunAt?: string
  lastDurationMs?: number
  lastOk?: boolean
  lastSummary?: string
  lastError?: string
  runCount?: number
  failCount?: number
}

type CronJobView = {
  id: string
  name: string
  kind: 'http' | 'health' | 'releases'
  minute: number
  every?: number
  enabled: boolean
  url?: string
  method?: string
  secretHeader?: string
  secretValueSet?: boolean
  secretValueMasked?: string
  note?: string
  state: JobState | null
}

const loading = ref(true)
const jobs = ref<CronJobView[]>([])
const serverTime = ref('')
const lastHealth = ref<any>(null)
const lastReleases = ref<any>(null)

const form = ref({ id: '', name: '', minute: 0, every: 60, url: '', method: 'POST', secretHeader: '', secretValue: '', note: '' })
// 触发器是 */5，只有 5 分钟槽位能触发
const MINUTE_SLOTS = Array.from({ length: 12 }, (_, i) => i * 5)
const EVERY_OPTIONS = [5, 10, 15, 20, 30, 60]
const saving = ref(false)
const running = ref(false)
const runResult = ref<any>(null)

async function load() {
  loading.value = true
  try {
    const d = await api<{ jobs: CronJobView[]; caches: { lastHealth: any; lastReleases: any }; serverTime: string }>('/api/admin/cron/jobs')
    jobs.value = d.jobs
    lastHealth.value = d.caches.lastHealth
    lastReleases.value = d.caches.lastReleases
    serverTime.value = d.serverTime
  } catch (e) {
    toastError(e, '加载调度任务失败')
  } finally {
    loading.value = false
  }
}

onMounted(load)

const builtinJobs = computed(() => jobs.value.filter((j) => j.id.startsWith('builtin:')))
const externalJobs = computed(() => jobs.value.filter((j) => !j.id.startsWith('builtin:')))

function slotLabel(j: CronJobView) {
  const every = j.every && j.every >= 5 ? j.every : 60
  if (every <= 5) return '每 5 分钟'
  if (every === 60) return `每小时第 ${String(j.minute).padStart(2, '0')} 分`
  return `每 ${every} 分钟的 :${String(j.minute).padStart(2, '0')} 分`
}

const nextDueLabel = computed(() => {
  const enabled = jobs.value.filter((j) => j.enabled)
  if (!enabled.length) return '—'
  const now = new Date()
  // 下一次 */5 触发：UTC 分钟向上取整到 5 的倍数
  const m = now.getUTCMinutes()
  const slot = Math.ceil(m / 5) * 5
  const next = new Date(now)
  next.setUTCSeconds(0, 0)
  next.setUTCMinutes(slot)
  return `${String(next.getUTCHours()).padStart(2, '0')}:${String(next.getUTCMinutes()).padStart(2, '0')} UTC 前后`
})

async function toggleJob(j: CronJobView) {
  try {
    await api('/api/admin/cron/jobs', { method: 'PUT', body: JSON.stringify({ job: { id: j.id, enabled: !j.enabled } }) })
    await load()
    toast(`已${j.enabled ? '暂停' : '启用'}「${j.name}」`, 'success')
  } catch (e) {
    toastError(e)
  }
}

async function runNow() {
  running.value = true
  runResult.value = null
  try {
    const d = await api('/api/admin/cron/run', { method: 'POST', body: JSON.stringify({}) })
    runResult.value = d
    toast(d.ran ? `本轮执行 ${d.ran} 个任务` : '当前分钟没有到期任务', d.ran ? 'success' : 'info')
    await load()
  } catch (e) {
    toastError(e, '触发失败')
  } finally {
    running.value = false
  }
}

async function resetState() {
  if (!confirm('清空所有任务的运行记录？')) return
  try {
    await api('/api/admin/cron/state/reset', { method: 'POST', body: JSON.stringify({}) })
    toast('已清空运行记录', 'success')
    await load()
  } catch (e) {
    toastError(e)
  }
}

function pickJob(j: CronJobView) {
  form.value = {
    id: j.id,
    name: j.name,
    minute: MINUTE_SLOTS.includes(j.minute) ? j.minute : 0,
    every: EVERY_OPTIONS.includes(j.every || 60) ? j.every || 60 : 60,
    url: j.url || '',
    method: j.method || 'POST',
    secretHeader: j.secretHeader || '',
    secretValue: '',
    note: j.note || '',
  }
}

function clearForm() {
  form.value = { id: '', name: '', minute: 0, every: 60, url: '', method: 'POST', secretHeader: '', secretValue: '', note: '' }
}

async function saveJob() {
  if (!form.value.name.trim()) return toast('任务名称必填', 'error')
  saving.value = true
  try {
    const payload: any = {
      id: form.value.id || `ext:${form.value.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: form.value.name.trim(),
      kind: 'http',
      minute: Number(form.value.minute) || 0,
      every: form.value.every,
      enabled: true,
      url: form.value.url.trim(),
      method: form.value.method,
      secretHeader: form.value.secretHeader.trim(),
      secretValue: form.value.secretValue,
      note: form.value.note.trim(),
    }
    await api('/api/admin/cron/jobs', { method: 'PUT', body: JSON.stringify({ job: payload }) })
    toast('已保存任务', 'success')
    clearForm()
    await load()
  } catch (e) {
    toastError(e, '保存失败')
  } finally {
    saving.value = false
  }
}

async function removeJob(j: CronJobView) {
  if (!confirm(`删除外部任务「${j.name}」？`)) return
  try {
    await api('/api/admin/cron/jobs', { method: 'PUT', body: JSON.stringify({ job: { id: j.id, _delete: true } }) })
    await load()
    toast('已删除', 'success')
  } catch (e) {
    toastError(e)
  }
}

function fmtTime(t?: string) {
  if (!t) return '—'
  try {
    return new Date(t).toLocaleString('zh-CN', { hour12: false })
  } catch {
    return t
  }
}

function stateIcon(s?: JobState | null) {
  if (!s?.lastRunAt) return null
  return s.lastOk ? CheckCircle2 : XCircle
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-semibold tracking-tight">定时任务</h1>
        <p class="mt-1 max-w-[620px] text-[13px] leading-relaxed text-[var(--muted)]">
          本 Worker 只占用 1 个 Cron 触发器（每 5 分钟一次），在同一个入口里按分钟分派本站巡检、Releases 同步与其他项目的定时回调——其他项目不用各自再占账号的 Cron 配额。当前时间 {{ serverTime || '—' }}，下一次到期 {{ nextDueLabel }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <button class="btn" :disabled="loading" @click="load"><RefreshCw :size="14" :class="{ 'animate-spin': loading }" /> 刷新</button>
        <button class="btn" :disabled="running" @click="runNow"><Play :size="13" /> {{ running ? '执行中…' : '运行本轮到期任务' }}</button>
        <button class="btn btn-ghost" @click="resetState"><RotateCcw :size="13" /> 清空运行记录</button>
      </div>
    </div>

    <div v-if="runResult" class="card overflow-hidden">
      <div class="border-b border-[var(--border)] px-5 py-3.5">
        <h2 class="text-[13px] font-semibold">本轮执行结果</h2>
        <p class="mono mt-1 text-[11px] text-[var(--muted)]">UTC 分钟 {{ runResult.minute }} · 到期 {{ runResult.due }} 个 · 实际执行 {{ runResult.ran }} 个</p>
      </div>
      <div v-if="!runResult.results?.length" class="px-5 py-5 text-[12.5px] text-[var(--muted)]">当前分钟内没有启用的到期任务（调度按每分钟对齐，见下方任务表）。</div>
      <ul v-else class="divide-y divide-[var(--border)]">
        <li v-for="r in runResult.results" :key="r.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-[12.5px]">
          <span class="flex items-center gap-1.5 font-medium" :class="r.ok ? 'text-[var(--ok)]' : 'text-[var(--danger)]'">
            <CheckCircle2 v-if="r.ok" :size="13" /><XCircle v-else :size="13" />{{ r.name }}
          </span>
          <span class="mono text-[11px] text-[var(--muted)]">{{ r.ms }} ms</span>
          <span class="text-[var(--muted)]">{{ r.summary }}</span>
        </li>
      </ul>
    </div>

    <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div class="space-y-5">
        <!-- 内置任务 -->
        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
            <h2 class="text-[13px] font-semibold">本站内置任务</h2>
            <span class="mono text-[11px] text-[var(--muted)]">错开槽位 · 单个触发器</span>
          </div>
          <div v-if="loading" class="px-5 py-8 text-center text-[13px] text-[var(--muted)]">加载中…</div>
          <ul v-else class="divide-y divide-[var(--border)]">
            <li v-for="j in builtinJobs" :key="j.id" class="px-5 py-3.5">
              <div class="flex flex-wrap items-center gap-2">
                <component :is="stateIcon(j.state)" v-if="stateIcon(j.state)" :size="14" :class="j.state?.lastOk ? 'text-[var(--ok)]' : 'text-[var(--danger)]'" />
                <span class="text-[13.5px] font-medium">{{ j.name }}</span>
                <span class="pill pill-active !text-[10px]">内置</span>
                <span class="mono text-[11px] text-[var(--muted)]">{{ slotLabel(j) }}</span>
                <button class="btn btn-sm ml-auto" @click="toggleJob(j)">
                  <PauseCircle v-if="j.enabled" :size="12" /> {{ j.enabled ? '暂停' : '启用' }}
                </button>
              </div>
              <p class="mt-1 text-[12px] text-[var(--muted)]">{{ j.note }}</p>
              <p v-if="j.state?.lastRunAt" class="mt-1.5 text-[12px] text-[var(--text-2)]">
                {{ j.state.lastOk ? '通过' : '异常' }} · {{ fmtTime(j.state.lastRunAt) }} · {{ j.state.lastSummary }}
                <span class="mono ml-1 text-[11px] text-[var(--muted)]">（第 {{ j.state.runCount }} 次，失败 {{ j.state.failCount }}）</span>
              </p>
              <p v-else class="mt-1.5 text-[12px] text-[var(--muted)]">尚无运行记录</p>
            </li>
          </ul>
        </div>

        <!-- 外部项目回调 -->
        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
            <h2 class="text-[13px] font-semibold">其他项目回调任务</h2>
            <span class="mono text-[11px] text-[var(--muted)]">{{ externalJobs.length }} 个</span>
          </div>
          <div v-if="!externalJobs.length" class="px-5 py-8 text-center text-[13px] text-[var(--muted)]">还没有登记外部任务</div>
          <ul v-else class="divide-y divide-[var(--border)]">
            <li v-for="j in externalJobs" :key="j.id" class="px-5 py-3.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[13.5px] font-medium">{{ j.name }}</span>
                <span class="pill !text-[10px]" :class="j.url ? 'pill-active' : 'pill-archived'">{{ j.url ? '已配置回调' : '待配置回调' }}</span>
                <span class="mono text-[11px] text-[var(--muted)]">{{ slotLabel(j) }}</span>
                <span class="ml-auto flex items-center gap-1.5">
                  <button class="btn btn-sm" @click="pickJob(j)">编辑</button>
                  <button class="btn btn-sm" @click="toggleJob(j)"><PauseCircle v-if="j.enabled" :size="12" /> {{ j.enabled ? '暂停' : '启用' }}</button>
                  <button class="btn btn-sm btn-danger" @click="removeJob(j)"><Trash2 :size="12" /></button>
                </span>
              </div>
              <p v-if="j.url" class="mono mt-1.5 flex items-center gap-1 truncate text-[11.5px] text-[var(--muted)]">
                {{ j.method }} {{ j.url }}
                <a :href="j.url" target="_blank" rel="noopener" class="text-[var(--muted)] hover:text-[var(--accent)]"><ExternalLink :size="11" /></a>
              </p>
              <p v-if="j.secretHeader" class="mono mt-0.5 text-[11px] text-[var(--muted)]">{{ j.secretHeader }}: {{ j.secretValueSet ? j.secretValueMasked : '未设置' }}</p>
              <p class="mt-1 text-[12px] text-[var(--muted)]">{{ j.note }}</p>
              <p v-if="j.state?.lastRunAt" class="mt-1.5 text-[12px] text-[var(--text-2)]">
                {{ j.state.lastOk ? '成功' : '失败' }} · {{ fmtTime(j.state.lastRunAt) }} · {{ j.state.lastSummary }}
              </p>
              <p v-else class="mt-1.5 text-[12px] text-[var(--muted)]">尚无运行记录</p>
            </li>
          </ul>
          <p class="border-t border-[var(--border)] px-5 py-2.5 text-[11px] leading-relaxed text-[var(--muted)]">
            说明：其他项目只需提供一个 HTTP 回调入口（如 /api/cron 或自己的定时接口），在下面的表单里登记「每小时第几分钟」即可——不用再给它们单独配 Cron Trigger，所以只占本 Worker 这一个触发器配额。
          </p>
        </div>

        <!-- 缓存结果 -->
        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
            <h2 class="text-[13px] font-semibold">最近缓存结果</h2>
            <span class="mono text-[11px] text-[var(--muted)]">KV</span>
          </div>
          <div class="grid gap-3 px-5 py-4 sm:grid-cols-2">
            <div class="rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
              <div class="text-[11px] text-[var(--muted)]">链接可达性巡检</div>
              <p v-if="lastHealth" class="mono mt-1.5 text-[12px] text-[var(--text-2)]">
                {{ fmtTime(lastHealth.checkedAt) }} · 检查 {{ lastHealth.checked }} 个 · 异常 {{ lastHealth.failing }} 个
              </p>
              <p v-else class="mt-1.5 text-[12px] text-[var(--muted)]">暂无（尚未在整点分钟跑过）</p>
            </div>
            <div class="rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
              <div class="text-[11px] text-[var(--muted)]">GitHub Releases 同步</div>
              <p v-if="lastReleases" class="mono mt-1.5 text-[12px] text-[var(--text-2)]">
                {{ fmtTime(lastReleases.checkedAt) }} · {{ lastReleases.projects }} 个仓库 · 新增 {{ lastReleases.inserted }} · 失败 {{ lastReleases.failed }}
              </p>
              <p v-else class="mt-1.5 text-[12px] text-[var(--muted)]">暂无</p>
            </div>
          </div>
        </div>
      </div>

      <!-- 右列：新增/编辑外部任务 -->
      <div class="card p-5">
        <div class="mb-4 flex items-center gap-2">
          <Clock :size="15" class="text-[var(--accent)]" />
          <h2 class="text-[13px] font-semibold">{{ form.id ? '编辑外部任务' : '登记外部任务' }}</h2>
          <button v-if="form.id" class="ml-auto text-[12px] text-[var(--muted)] hover:text-[var(--text)]" @click="clearForm">取消编辑</button>
        </div>
        <div class="space-y-3">
          <div class="field">
            <label class="label">任务名称</label>
            <input v-model="form.name" class="input" placeholder="例如：workbuddy-trae-checkin" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div class="field">
              <label class="label">重复周期</label>
              <select v-model.number="form.every" class="select mono">
                <option v-for="e in EVERY_OPTIONS" :key="e" :value="e">{{ e === 60 ? '每小时' : `每 ${e} 分钟` }}</option>
              </select>
            </div>
            <div class="field">
              <label class="label">偏移分钟（5 分钟槽位）</label>
              <select v-model.number="form.minute" class="select mono">
                <option v-for="m in MINUTE_SLOTS" :key="m" :value="m">第 {{ String(m).padStart(2, '0') }} 分</option>
              </select>
            </div>
          </div>
          <p class="text-[11px] leading-relaxed text-[var(--muted)]">
            触发器每 5 分钟一次：周期 10 分钟 + 偏移 0 → 每小时 :00/:10/:20… 触发；周期 60 分钟 + 偏移 15 → 每小时 :15 一次（UTC）。
          </p>
          <div class="field">
            <label class="label">回调 URL</label>
            <input v-model="form.url" class="input mono" placeholder="https://example.workers.dev/api/cron" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div class="field">
              <label class="label">方法</label>
              <select v-model="form.method" class="select"><option>POST</option><option>GET</option></select>
            </div>
            <div class="field">
              <label class="label">鉴权 Header</label>
              <input v-model="form.secretHeader" class="input mono" placeholder="X-Cron-Secret" />
            </div>
          </div>
          <div class="field">
            <label class="label">鉴权值（可选）</label>
            <input v-model="form.secretValue" type="password" class="input mono" placeholder="留空不修改（编辑时）" />
          </div>
          <div class="field">
            <label class="label">备注</label>
            <input v-model="form.note" class="input" placeholder="原来 cron 规则 / 用途说明" />
          </div>
          <button class="btn btn-primary btn-sm" :disabled="saving" @click="saveJob">
            <Save :size="13" /> {{ saving ? '保存中…' : form.id ? '保存修改' : '登记任务' }}
          </button>
          <p class="text-[11px] leading-relaxed text-[var(--muted)]">
            计费与配额：所有任务共用这一个 5 分钟 Cron 触发器；周期 60 分钟的外部回调每小时只被调用一次。免费版单次调用最多 50 个子请求，所以两个内置巡检任务错开槽位（各每 10 分钟一次）。
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
