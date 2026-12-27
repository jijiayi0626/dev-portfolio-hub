<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  RefreshCw,
  Server,
  Layers,
  Database,
  HardDrive,
  FolderOpen,
  Globe,
  Plus,
  Trash2,
  Cloud,
  Activity,
} from 'lucide-vue-next'
import { api } from '../../lib/api'
import { formatDate, relativeTime } from '../../lib/format'
import { toast, toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

const { t } = useI18n()
const tab = ref<'overview' | 'workers' | 'pages' | 'd1' | 'kv' | 'r2' | 'dns'>('overview')
const loading = ref(false)

const overview = ref<any>(null)
const workers = ref<any[]>([])
const pages = ref<any[]>([])
const d1s = ref<any[]>([])
const kvs = ref<any[]>([])
const r2s = ref<any[]>([])
const zones = ref<any[]>([])
const dnsRecords = ref<any[]>([])
const selectedZone = ref('')
const dnsLoading = ref(false)
const creating = ref(false)
const newRecord = ref({ type: 'A', name: '', content: '', ttl: 1, proxied: true })

const loaded = ref<Record<string, boolean>>({})

async function loadOverview() {
  loading.value = true
  try {
    overview.value = await api('/api/admin/cf/overview')
    loaded.value.overview = true
  } catch (e) {
    toastError(e, t('读取 Cloudflare 概览失败'))
  } finally {
    loading.value = false
  }
}

async function loadTab(key = tab.value) {
  if (key === 'overview') return loadOverview()
  loading.value = true
  try {
    if (key === 'workers') workers.value = (await api('/api/admin/cf/workers')).list || []
    if (key === 'pages') pages.value = (await api('/api/admin/cf/pages')).list || []
    if (key === 'd1') d1s.value = (await api('/api/admin/cf/d1')).list || []
    if (key === 'kv') kvs.value = (await api('/api/admin/cf/kv')).list || []
    if (key === 'r2') r2s.value = (await api('/api/admin/cf/r2')).list || []
    if (key === 'dns') {
      if (!zones.value.length) zones.value = (await api('/api/admin/cf/zones')).list || []
      if (selectedZone.value) await loadDns(selectedZone.value)
    }
    loaded.value[key] = true
  } catch (e) {
    toastError(e, t('读取数据失败'))
  } finally {
    loading.value = false
  }
}

function switchTab(key: any) {
  tab.value = key
  if (key === 'dns') {
    loadTab(key)
  } else if (!loaded.value[key]) {
    loadTab(key)
  }
}

async function loadDns(zoneId: string) {
  selectedZone.value = zoneId
  dnsLoading.value = true
  try {
    dnsRecords.value = (await api(`/api/admin/cf/zones/${zoneId}/dns`)).list || []
  } catch (e) {
    toastError(e, t('读取 DNS 记录失败'))
  } finally {
    dnsLoading.value = false
  }
}

async function createDns() {
  if (!selectedZone.value) return
  if (!newRecord.value.name.trim() || !newRecord.value.content.trim()) return toast(t('请填写主机记录与记录值'), 'error')
  if (!confirm(t('确定添加 DNS 记录吗？') + `\n${newRecord.value.type} ${newRecord.value.name} → ${newRecord.value.content}`)) return
  creating.value = true
  try {
    await api(`/api/admin/cf/zones/${selectedZone.value}/dns`, { method: 'POST', body: JSON.stringify(newRecord.value) })
    toast(t('DNS 记录已添加'), 'success')
    newRecord.value = { type: 'A', name: '', content: '', ttl: 1, proxied: true }
    await loadDns(selectedZone.value)
  } catch (e) {
    toastError(e, t('添加失败'))
  } finally {
    creating.value = false
  }
}

async function deleteDns(rec: any) {
  if (!confirm(t('确定删除这条 DNS 记录吗？') + `\n${rec.type} ${rec.name} → ${rec.content}`)) return
  try {
    await api(`/api/admin/cf/zones/${selectedZone.value}/dns/${rec.id}`, { method: 'DELETE' })
    toast(t('已删除'), 'success')
    await loadDns(selectedZone.value)
  } catch (e) {
    toastError(e, t('删除失败'))
  }
}

const tabs = computed(() => [
  { key: 'overview', label: t('概览'), icon: Activity },
  { key: 'workers', label: 'Workers', icon: Server },
  { key: 'pages', label: 'Pages', icon: Layers },
  { key: 'd1', label: 'D1', icon: Database },
  { key: 'kv', label: 'KV', icon: HardDrive },
  { key: 'r2', label: 'R2', icon: FolderOpen },
  { key: 'dns', label: t('域名与 DNS'), icon: Globe },
])

const maxRequests = computed(() => Math.max(1, ...(overview.value?.usage?.daily || []).map((d: any) => d.requests)))

onMounted(() => loadOverview())
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[20px] font-semibold tracking-tight">{{ t('Cloudflare 管理') }}</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">{{ t('查看账号下的 Workers、Pages、D1、KV、R2 与域名 DNS') }}</p>
      </div>
      <button class="btn" :disabled="loading" @click="loadTab()"><RefreshCw :size="14" :class="{ 'animate-spin': loading }" /> {{ t('刷新') }}</button>
    </div>

    <div class="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="relative flex shrink-0 items-center gap-1.5 px-3 pb-2.5 pt-1 text-[13px] transition"
        :class="tab === t.key ? 'text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text-2)]'"
        @click="switchTab(t.key)"
      >
        <component :is="t.icon" :size="13" />
        {{ t.label }}
        <span v-if="tab === t.key" class="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-[var(--accent)]" />
      </button>
    </div>

    <!-- 概览 -->
    <template v-if="tab === 'overview'">
      <div v-if="!overview && loading" class="card p-10 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>
      <template v-else-if="overview">
        <div class="card flex flex-wrap items-center gap-3 p-4">
          <div class="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)]">
            <Cloud :size="18" class="text-[var(--accent)]" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-[14px] font-semibold">{{ overview.account?.name || t('Cloudflare 账号') }}</div>
            <div class="mono mt-0.5 text-[11px] text-[var(--muted)]">{{ overview.accountId }}</div>
          </div>
          <span class="pill pill-active"><span class="pill-dot" />{{ t('已连接') }}</span>
        </div>

        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div class="card p-4"><div class="text-[11px] text-[var(--muted)]">Workers</div><div class="mono mt-1 text-[22px] font-semibold">{{ overview.counts.workers }}</div></div>
          <div class="card p-4"><div class="text-[11px] text-[var(--muted)]">Pages</div><div class="mono mt-1 text-[22px] font-semibold">{{ overview.counts.pages }}</div></div>
          <div class="card p-4"><div class="text-[11px] text-[var(--muted)]">{{ t('D1 数据库') }}</div><div class="mono mt-1 text-[22px] font-semibold">{{ overview.counts.d1 }}</div></div>
          <div class="card p-4"><div class="text-[11px] text-[var(--muted)]">{{ t('KV 命名空间') }}</div><div class="mono mt-1 text-[22px] font-semibold">{{ overview.counts.kv }}</div></div>
          <div class="card p-4"><div class="text-[11px] text-[var(--muted)]">{{ t('R2 存储桶') }}</div><div class="mono mt-1 text-[22px] font-semibold">{{ overview.counts.r2 }}</div></div>
          <div class="card p-4"><div class="text-[11px] text-[var(--muted)]">{{ t('域名') }}</div><div class="mono mt-1 text-[22px] font-semibold">{{ overview.counts.zones }}</div></div>
        </div>

        <div class="card p-5">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-[13px] font-semibold">{{ t('近 7 天 Workers 请求量') }}</h2>
            <span v-if="overview.usage" class="mono text-[12px] text-[var(--muted)]">
              {{ t('{r} 次请求 · {e} 次错误', { r: overview.usage.totalRequests, e: overview.usage.totalErrors }) }}
            </span>
          </div>
          <template v-if="overview.usage && overview.usage.daily?.length">
            <div class="flex h-[140px] items-end gap-2">
              <div v-for="d in overview.usage.daily" :key="d.date" class="group flex flex-1 flex-col items-center justify-end gap-1.5">
                <span class="mono text-[10px] text-[var(--muted)] opacity-0 transition group-hover:opacity-100">{{ d.requests }}</span>
                <div
                  class="w-full max-w-[46px] rounded-t-md transition"
                  :style="{ height: `${Math.max(4, (d.requests / maxRequests) * 100)}px`, background: 'linear-gradient(180deg, var(--accent), color-mix(in srgb, var(--accent) 45%, transparent))' }"
                />
                <span class="mono text-[10px] text-[var(--muted)]">{{ d.date.slice(5) }}</span>
              </div>
            </div>
          </template>
          <div v-else class="py-8 text-center text-[13px] text-[var(--muted)]">
            {{ t('暂无用量数据（当前 API 令牌可能没有 Analytics 读取权限，或免费套餐未开放该数据集）') }}
          </div>
        </div>

        <div class="card p-5 text-[12px] leading-relaxed text-[var(--muted)]">
          <p class="mb-2 text-[13px] font-semibold text-[var(--text)]">{{ t('本项目自身') }}</p>
          {{ t('这个站点自己就是一个 Worker：') }}<code class="mono text-[var(--accent)]">dev-portfolio-hub</code>{{ t('，前端静态资源走 Workers Static Assets，接口走同一 Worker 的') }} <code class="mono text-[var(--accent)]">/api/*</code>{{ t('。在「Workers」标签页里能看到它。') }}
        </div>
      </template>
    </template>

    <!-- Workers -->
    <div v-else-if="tab === 'workers'" class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table">
          <thead><tr><th>{{ t('脚本名称') }}</th><th>{{ t('兼容性版本') }}</th><th>{{ t('最后修改') }}</th><th>{{ t('创建时间') }}</th></tr></thead>
          <tbody>
            <tr v-for="w in workers" :key="w.id">
              <td class="mono text-[12px] font-medium">{{ w.id }}</td>
              <td class="mono text-[12px] text-[var(--muted)]">{{ w.tag || '—' }}</td>
              <td class="whitespace-nowrap text-[12px] text-[var(--muted)]">{{ relativeTime(w.modified_on) }}</td>
              <td class="whitespace-nowrap text-[12px] text-[var(--muted)]">{{ formatDate(w.created_on) }}</td>
            </tr>
            <tr v-if="!workers.length"><td colspan="4" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('没有 Workers') }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Pages -->
    <div v-else-if="tab === 'pages'" class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table">
          <thead><tr><th>{{ t('项目') }}</th><th>{{ t('生产分支') }}</th><th>{{ t('最近部署') }}</th><th>{{ t('状态') }}</th></tr></thead>
          <tbody>
            <tr v-for="p in pages" :key="p.name">
              <td>
                <div class="font-medium">{{ p.name }}</div>
                <a :href="`https://${p.subdomain}.pages.dev`" target="_blank" class="mono text-[11px] text-[var(--muted)] hover:text-[var(--accent)]">{{ p.subdomain }}.pages.dev</a>
              </td>
              <td class="mono text-[12px]">{{ p.production_branch || '—' }}</td>
              <td class="whitespace-nowrap text-[12px] text-[var(--muted)]">{{ p.latest_deployment ? relativeTime(p.latest_deployment.created_on) : '—' }}</td>
              <td>
                <span v-if="p.latest_deployment" class="pill" :class="p.latest_deployment.status === 'success' ? 'pill-active' : 'pill-experiment'">
                  <span class="pill-dot" />{{ p.latest_deployment.status || t('未知') }}
                </span>
                <span v-else class="text-[12px] text-[var(--muted)]">—</span>
              </td>
            </tr>
            <tr v-if="!pages.length"><td colspan="4" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('账号下没有 Pages 项目（本项目不使用 Pages）') }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- D1 -->
    <div v-else-if="tab === 'd1'" class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table">
          <thead><tr><th>{{ t('数据库') }}</th><th>UUID</th><th>{{ t('版本') }}</th><th>{{ t('创建时间') }}</th></tr></thead>
          <tbody>
            <tr v-for="d in d1s" :key="d.uuid">
              <td class="font-medium">{{ d.name }}</td>
              <td class="mono text-[11px] text-[var(--muted)]">{{ d.uuid }}</td>
              <td class="mono text-[12px]">{{ d.version || '—' }}</td>
              <td class="whitespace-nowrap text-[12px] text-[var(--muted)]">{{ formatDate(d.created_at) }}</td>
            </tr>
            <tr v-if="!d1s.length"><td colspan="4" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('没有数据库') }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- KV -->
    <div v-else-if="tab === 'kv'" class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table">
          <thead><tr><th>{{ t('命名空间') }}</th><th>ID</th></tr></thead>
          <tbody>
            <tr v-for="k in kvs" :key="k.id">
              <td class="font-medium">{{ k.title }}</td>
              <td class="mono text-[11px] text-[var(--muted)]">{{ k.id }}</td>
            </tr>
            <tr v-if="!kvs.length"><td colspan="2" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('没有 KV 命名空间') }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- R2 -->
    <div v-else-if="tab === 'r2'" class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table">
          <thead><tr><th>{{ t('存储桶') }}</th><th>{{ t('位置') }}</th><th>{{ t('存储类型') }}</th><th>{{ t('创建时间') }}</th></tr></thead>
          <tbody>
            <tr v-for="b in r2s" :key="b.name">
              <td class="mono text-[12px] font-medium">{{ b.name }}</td>
              <td class="text-[12px] text-[var(--muted)]">{{ b.location || 'auto' }}</td>
              <td class="text-[12px] text-[var(--muted)]">{{ b.storage_class || 'Standard' }}</td>
              <td class="whitespace-nowrap text-[12px] text-[var(--muted)]">{{ formatDate(b.creation_date) }}</td>
            </tr>
            <tr v-if="!r2s.length"><td colspan="4" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('没有存储桶') }}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 域名与 DNS -->
    <template v-else-if="tab === 'dns'">
      <div class="grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div class="card overflow-hidden">
          <div class="border-b border-[var(--border)] px-4 py-3 text-[13px] font-semibold">{{ t('域名（{n}）', { n: zones.length }) }}</div>
          <div class="max-h-[520px] overflow-auto">
            <button
              v-for="z in zones"
              :key="z.id"
              class="flex w-full items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 text-left transition last:border-0 hover:bg-[var(--surface-2)]"
              :class="{ 'bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]': selectedZone === z.id }"
              @click="loadDns(z.id)"
            >
              <div class="min-w-0">
                <div class="mono truncate text-[12px] font-medium">{{ z.name }}</div>
                <div class="text-[11px] text-[var(--muted)]">{{ z.plan || '—' }} · {{ z.status }}</div>
              </div>
              <span class="h-1.5 w-1.5 shrink-0 rounded-full" :style="{ background: z.status === 'active' ? 'var(--ok)' : 'var(--muted)' }" />
            </button>
          </div>
        </div>

        <div class="min-w-0 space-y-4">
          <div v-if="!selectedZone" class="card flex items-center justify-center px-6 py-16 text-[13px] text-[var(--muted)]">
            {{ t('先在左侧选择一个域名') }}
          </div>
          <template v-else>
            <div class="card p-4">
              <h2 class="mb-3 text-[13px] font-semibold">{{ t('新增 DNS 记录') }}</h2>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label class="label">{{ t('类型') }}</label>
                  <select v-model="newRecord.type" class="select">
                    <option v-for="t in ['A', 'AAAA', 'CNAME', 'TXT', 'MX']" :key="t" :value="t">{{ t }}</option>
                  </select>
                </div>
                <div class="lg:col-span-2">
                  <label class="label">{{ t('名称（主机记录）') }}</label>
                  <input v-model="newRecord.name" class="input mono" :placeholder="t('www 或 @ 或 完整域名')" />
                </div>
                <div class="lg:col-span-2">
                  <label class="label">{{ t('内容（记录值）') }}</label>
                  <input v-model="newRecord.content" class="input mono" placeholder="192.0.2.1 或 target.example.com" />
                </div>
              </div>
              <div class="mt-3 flex flex-wrap items-center gap-4">
                <label class="flex items-center gap-2 text-[12px] text-[var(--text-2)]">
                  <input v-model="newRecord.proxied" type="checkbox" class="h-3.5 w-3.5 accent-[var(--accent)]" />
                  {{ t('代理（橙云）') }}
                </label>
                <div class="flex items-center gap-2 text-[12px] text-[var(--muted)]">
                  TTL
                  <select v-model.number="newRecord.ttl" class="select !w-[88px] !py-1 !text-[12px]">
                    <option :value="1">{{ t('自动') }}</option>
                    <option :value="120">{{ t('2 分钟') }}</option>
                    <option :value="600">{{ t('10 分钟') }}</option>
                    <option :value="3600">{{ t('1 小时') }}</option>
                  </select>
                </div>
                <button class="btn btn-primary btn-sm ml-auto" :disabled="creating" @click="createDns">
                  <Plus :size="12" /> {{ creating ? t('提交中…') : t('添加记录') }}
                </button>
              </div>
            </div>

            <div class="card overflow-hidden">
              <div class="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <h2 class="text-[13px] font-semibold">{{ t('DNS 记录') }}</h2>
                <span class="mono text-[11px] text-[var(--muted)]">{{ dnsLoading ? t('加载中…') : t('{n} 条', { n: dnsRecords.length }) }}</span>
              </div>
              <div class="overflow-x-auto">
                <table class="table">
                  <thead><tr><th>{{ t('类型') }}</th><th>{{ t('名称') }}</th><th>{{ t('内容') }}</th><th>TTL</th><th>{{ t('代理') }}</th><th class="text-right">{{ t('操作') }}</th></tr></thead>
                  <tbody>
                    <tr v-for="r in dnsRecords" :key="r.id">
                      <td><span class="tag mono">{{ r.type }}</span></td>
                      <td class="mono text-[12px]">{{ r.name }}</td>
                      <td class="mono max-w-[260px] truncate text-[12px] text-[var(--muted)]">{{ r.content }}</td>
                      <td class="mono text-[12px] text-[var(--muted)]">{{ r.ttl === 1 ? t('自动') : r.ttl }}</td>
                      <td>
                        <span v-if="r.proxied" class="pill pill-active !text-[10px]">{{ t('已代理') }}</span>
                        <span v-else class="text-[12px] text-[var(--muted)]">{{ t('仅 DNS') }}</span>
                      </td>
                      <td class="text-right">
                        <button class="btn btn-sm btn-danger" @click="deleteDns(r)"><Trash2 :size="12" /></button>
                      </td>
                    </tr>
                    <tr v-if="!dnsRecords.length && !dnsLoading"><td colspan="6" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('没有 DNS 记录') }}</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
