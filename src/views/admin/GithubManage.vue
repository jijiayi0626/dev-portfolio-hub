<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  RefreshCw,
  Star,
  GitFork,
  GitPullRequest,
  CircleDot,
  Users,
  ExternalLink,
  Search,
  Download,
  X,
  GitCommitHorizontal,
  Award,
  History,
} from 'lucide-vue-next'
import { api } from '../../lib/api'
import { formatDate, relativeTime, compactNumber } from '../../lib/format'
import { toast, toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

const router = useRouter()
const { t } = useI18n()
const tab = ref<'repos' | 'contrib' | 'orgs'>('repos')

// ── 概览 ──
const overview = ref<any>(null)
const overviewLoading = ref(true)

async function loadOverview() {
  overviewLoading.value = true
  try {
    overview.value = await api('/api/admin/github/overview')
  } catch (e) {
    toastError(e, t('读取 GitHub 信息失败'))
  } finally {
    overviewLoading.value = false
  }
}

// ── 我的仓库 ──
const repos = ref<any[]>([])
const reposLoading = ref(false)
const repoQuery = ref('')
const importing = ref('')

async function loadRepos(refresh = false) {
  reposLoading.value = true
  try {
    const data = await api<{ list: any[] }>(`/api/admin/github/repos${refresh ? '?refresh=1' : ''}`)
    repos.value = data.list
  } catch (e) {
    toastError(e, t('读取仓库失败'))
  } finally {
    reposLoading.value = false
  }
}

const filteredRepos = computed(() => {
  const kw = repoQuery.value.trim().toLowerCase()
  const list = repos.value.filter((r) => !kw || `${r.name} ${r.description} ${r.language}`.toLowerCase().includes(kw))
  return [...list].sort((a, b) => Number(a.private) - Number(b.private) || b.stars - a.stars)
})

async function importRepo(r: any) {
  importing.value = r.full_name
  try {
    const data = await api<{ id: number }>('/api/admin/github/import', {
      method: 'POST',
      body: JSON.stringify({ full_name: r.full_name }),
    })
    toast(t('已导入为项目，正在打开发布设置…'), 'success')
    router.push(`/admin/projects/${data.id}/edit`)
  } catch (e) {
    toastError(e, t('导入失败'))
  } finally {
    importing.value = ''
  }
}

const bulkImporting = ref(false)
async function importAllRepos() {
  if (!confirm(t('把 GitHub 上还没有对应项目的仓库全部导入为项目？已有项目会按仓库地址跳过。'))) return
  bulkImporting.value = true
  try {
    const res = await api<{ total: number; created: number; skipped: number }>('/api/admin/github/import-all', {
      method: 'POST',
      body: JSON.stringify({}),
    })
    toast(t('扫描 {total} 个仓库：新建 {created} 个项目，跳过 {skipped} 个', { total: res.total, created: res.created, skipped: res.skipped }), 'success')
    await loadRepos()
  } catch (e) {
    toastError(e, t('批量导入失败'))
  } finally {
    bulkImporting.value = false
  }
}

const syncingReleases = ref(false)
async function syncAllReleases() {
  syncingReleases.value = true
  try {
    const res = await api<{ projects: number; inserted: number; skipped: number; failed: number }>(
      '/api/admin/github/sync-releases',
      { method: 'POST', body: JSON.stringify({}) },
    )
    const msg = t('检查 {p} 个仓库：新增 {inserted} 条更新日志，跳过 {skipped} 条已有', { p: res.projects, inserted: res.inserted, skipped: res.skipped }) + (res.failed ? t('，{n} 个失败', { n: res.failed }) : '')
    toast(msg, res.failed ? 'error' : res.inserted ? 'success' : 'info')
  } catch (e) {
    toastError(e, t('同步更新日志失败'))
  } finally {
    syncingReleases.value = false
  }
}

// ── 贡献 ──
const contrib = ref<any>(null)
const contribLoading = ref(false)
const year = ref(new Date().getFullYear())

async function loadContrib(y = year.value) {
  contribLoading.value = true
  year.value = y
  try {
    contrib.value = await api(`/api/admin/github/contributions?year=${y}`)
  } catch (e) {
    toastError(e, t('读取贡献数据失败'))
  } finally {
    contribLoading.value = false
  }
}

const heatWeeks = computed(() => {
  const days = contrib.value?.calendar?.days || []
  const weeks: any[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  return weeks
})

function heatColor(count: number) {
  if (!count) return 'var(--surface-2)'
  if (count <= 2) return 'color-mix(in srgb, var(--accent) 28%, var(--surface-2))'
  if (count <= 4) return 'color-mix(in srgb, var(--accent) 50%, var(--surface-2))'
  if (count <= 7) return 'color-mix(in srgb, var(--accent) 72%, var(--surface-2))'
  return 'var(--accent)'
}

// 贡献项目详情弹窗
const activity = ref<any>(null)
const activityLoading = ref(false)
const activityRepo = ref('')
const activityOpen = ref(false)
const activityTab = ref<'prs' | 'issues'>('prs')

async function openActivity(repoName: string) {
  activityOpen.value = true
  activityRepo.value = repoName
  activityLoading.value = true
  activity.value = null
  activityTab.value = 'prs'
  try {
    const [owner, repo] = repoName.split('/')
    activity.value = await api(`/api/admin/github/contributions/${owner}/${repo}/activity`)
    if (!activity.value.prs?.length && activity.value.issues?.length) activityTab.value = 'issues'
  } catch (e) {
    toastError(e, t('读取贡献详情失败'))
  } finally {
    activityLoading.value = false
  }
}

// ── 组织 / 成员 ──
const orgs = ref<any[]>([])
const orgsLoading = ref(false)
const orgsLoaded = ref(false)
async function loadOrgs() {
  if (orgsLoaded.value) return
  orgsLoading.value = true
  try {
    const data = await api<{ list: any[] }>('/api/admin/github/orgs')
    orgs.value = data.list
    orgsLoaded.value = true
  } catch (e) {
    toastError(e, t('读取组织失败'))
  } finally {
    orgsLoading.value = false
  }
}

function switchTab(t: 'repos' | 'contrib' | 'orgs') {
  tab.value = t
  if (t === 'contrib' && !contrib.value) loadContrib()
  if (t === 'orgs') loadOrgs()
}

onMounted(() => {
  loadOverview()
  loadRepos()
})

const ratePercent = computed(() => {
  const r = overview.value?.rate
  return r ? Math.round((r.remaining / r.limit) * 100) : 0
})
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[20px] font-semibold tracking-tight">{{ t('GitHub 管理') }}</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">{{ t('我的仓库、我参与贡献的外部项目，以及组织成员') }}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="btn" :disabled="syncingReleases" :title="t('读取所有项目的 GitHub Releases，写成更新日志')" @click="syncAllReleases">
          <History :size="14" :class="{ 'animate-spin': syncingReleases }" /> {{ syncingReleases ? t('同步中…') : t('同步 Releases 到更新日志') }}
        </button>
        <button class="btn" :disabled="bulkImporting" :title="t('把还没有对应项目的仓库全部导入')" @click="importAllRepos">
          <Download :size="14" :class="{ 'animate-pulse': bulkImporting }" /> {{ bulkImporting ? t('导入中…') : t('全部导入为项目') }}
        </button>
        <button class="btn" :disabled="reposLoading" @click="loadRepos(true)"><RefreshCw :size="14" :class="{ 'animate-spin': reposLoading }" /> {{ t('同步最新数据') }}</button>
      </div>
    </div>

    <!-- 账号概览 -->
    <div v-if="overview" class="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <img :src="overview.user.avatar_url" class="h-12 w-12 rounded-[8px] border border-[var(--border)]" :alt="overview.user.login" />
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[14px] font-semibold">{{ overview.user.name }}</span>
          <a :href="overview.user.html_url" target="_blank" class="mono text-[12px] text-[var(--muted)] hover:text-[var(--accent)]">@{{ overview.user.login }}</a>
        </div>
        <p class="mt-0.5 line-clamp-1 text-[12px] text-[var(--muted)]">{{ overview.user.bio || t('这个账号还没有填写简介') }}</p>
      </div>
      <div class="flex flex-wrap gap-4 text-[12px]">
        <div><div class="text-[var(--muted)]">{{ t('仓库') }}</div><div class="mono mt-0.5 text-[15px] font-semibold">{{ overview.stats.repos }}</div></div>
        <div><div class="text-[var(--muted)]">{{ t('公开 / 私有') }}</div><div class="mono mt-0.5 text-[15px] font-semibold">{{ overview.stats.publicRepos }} / {{ overview.stats.privateRepos }}</div></div>
        <div><div class="text-[var(--muted)]">{{ t('累计 Star') }}</div><div class="mono mt-0.5 text-[15px] font-semibold">{{ overview.stats.stars }}</div></div>
        <div v-if="overview.rate"><div class="text-[var(--muted)]">{{ t('API 配额') }}</div><div class="mono mt-0.5 text-[15px] font-semibold">{{ overview.rate.remaining }}/{{ overview.rate.limit }}</div></div>
      </div>
    </div>
    <div v-else-if="overviewLoading" class="card h-[92px] animate-pulse !bg-[var(--surface-2)] opacity-60" />

    <!-- Tabs -->
    <div class="flex gap-1 border-b border-[var(--border)]">
      <button
        v-for="t in [
          { key: 'repos', label: t('我的仓库'), count: repos.length },
          { key: 'contrib', label: t('我贡献的项目'), count: contrib?.externalRepos?.length ?? null },
          { key: 'orgs', label: t('组织与成员'), count: orgs.length || null },
        ]"
        :key="t.key"
        class="relative px-3.5 pb-2.5 pt-1 text-[13px] transition"
        :class="tab === t.key ? 'text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text-2)]'"
        @click="switchTab(t.key as any)"
      >
        {{ t.label }}
        <span v-if="t.count !== null" class="mono ml-1 text-[11px] text-[var(--muted)]">{{ t.count }}</span>
        <span v-if="tab === t.key" class="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-[var(--accent)]" />
      </button>
    </div>

    <!-- 我的仓库 -->
    <template v-if="tab === 'repos'">
      <div class="relative max-w-sm">
        <Search :size="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
        <input v-model="repoQuery" class="input !pl-9" :placeholder="t('搜索仓库名称、描述或语言…')" />
      </div>
      <div class="card overflow-hidden">
        <div class="overflow-x-auto">
          <table class="table">
            <thead>
              <tr><th>{{ t('仓库') }}</th><th>{{ t('语言') }}</th><th>Star</th><th>Fork</th><th>{{ t('最近推送') }}</th><th class="text-right">{{ t('操作') }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in filteredRepos" :key="r.full_name">
                <td class="min-w-[280px]">
                  <div class="flex items-center gap-2">
                    <a :href="r.html_url" target="_blank" class="font-medium hover:text-[var(--accent)]">{{ r.name }}</a>
                    <span v-if="r.private" class="pill pill-experiment !text-[10px]">{{ t('私有') }}</span>
                    <span v-if="r.fork" class="pill !text-[10px]">Fork</span>
                    <span v-if="r.archived" class="pill pill-archived !text-[10px]">{{ t('归档') }}</span>
                  </div>
                  <p class="mt-0.5 line-clamp-1 text-[12px] text-[var(--muted)]">{{ r.description || t('（无描述）') }}</p>
                </td>
                <td class="whitespace-nowrap text-[12px] text-[var(--text-2)]">{{ r.language || '—' }}</td>
                <td class="mono whitespace-nowrap text-[12px]"><span class="inline-flex items-center gap-1"><Star :size="11" class="text-[var(--muted)]" />{{ r.stars }}</span></td>
                <td class="mono whitespace-nowrap text-[12px]"><span class="inline-flex items-center gap-1"><GitFork :size="11" class="text-[var(--muted)]" />{{ r.forks }}</span></td>
                <td class="whitespace-nowrap text-[12px] text-[var(--muted)]">{{ relativeTime(r.pushed_at) }}</td>
                <td>
                  <div class="flex justify-end gap-1.5">
                    <a :href="r.html_url" target="_blank" class="btn btn-sm btn-ghost"><ExternalLink :size="12" /></a>
                    <button class="btn btn-sm" :disabled="importing === r.full_name" @click="importRepo(r)">
                      <Download :size="12" /> {{ importing === r.full_name ? t('导入中') : t('导入为项目') }}
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="reposLoading"><td colspan="6" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</td></tr>
              <tr v-else-if="!filteredRepos.length"><td colspan="6" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('没有匹配的仓库') }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- 我贡献的项目 -->
    <template v-else-if="tab === 'contrib'">
      <div v-if="contribLoading && !contrib" class="card p-10 text-center text-[13px] text-[var(--muted)]">{{ t('正在拉取 GitHub 贡献数据…') }}</div>
      <template v-else-if="contrib">
        <div class="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div class="card p-3.5">
            <div class="text-[11px] text-[var(--muted)]">{{ t('年度总贡献') }}</div>
            <div class="mono mt-1 text-[22px] font-semibold">{{ contrib.totals.contributions }}</div>
          </div>
          <div class="card p-3.5">
            <div class="text-[11px] text-[var(--muted)]">{{ t('提交数') }}</div>
            <div class="mono mt-1 text-[22px] font-semibold">{{ contrib.totals.commits }}</div>
          </div>
          <div class="card p-3.5">
            <div class="text-[11px] text-[var(--muted)]">Pull Request</div>
            <div class="mono mt-1 text-[22px] font-semibold">{{ contrib.totals.prs }}</div>
          </div>
          <div class="card p-3.5">
            <div class="text-[11px] text-[var(--muted)]">Issue</div>
            <div class="mono mt-1 text-[22px] font-semibold">{{ contrib.totals.issues }}</div>
          </div>
          <div class="card p-3.5">
            <div class="text-[11px] text-[var(--muted)]">Code Review</div>
            <div class="mono mt-1 text-[22px] font-semibold">{{ contrib.totals.reviews }}</div>
          </div>
          <div class="card p-3.5">
            <div class="text-[11px] text-[var(--muted)]">{{ t('外部仓库') }}</div>
            <div class="mono mt-1 text-[22px] font-semibold">{{ contrib.externalRepos.length }}</div>
          </div>
        </div>

        <!-- 热力图 -->
        <div class="card p-5">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-[13px] font-semibold">{{ t('贡献热力图 · {year}', { year }) }}</h2>
            <div class="flex items-center gap-2">
              <select class="select !w-[96px] !py-1.5 !text-[12px]" :value="year" @change="loadContrib(Number(($event.target as HTMLSelectElement).value))">
                <option v-for="y in contrib.years" :key="y" :value="y">{{ t('{y} 年', { y }) }}</option>
              </select>
            </div>
          </div>
          <div class="overflow-x-auto pb-1">
            <div class="flex min-w-[720px] gap-[3px]">
              <div v-for="(week, wi) in heatWeeks" :key="wi" class="flex flex-col gap-[3px]">
                <div
                  v-for="d in week"
                  :key="d.date"
                  class="h-[11px] w-[11px] rounded-[8px]"
                  :style="{ background: heatColor(d.count) }"
                  :title="t('{date} · {n} 次贡献', { date: d.date, n: d.count })"
                />
              </div>
            </div>
          </div>
          <div class="mt-2 flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>{{ t('近一年按日统计；GitHub 只保留有限的历史明细') }}</span>
            <span class="flex items-center gap-1">
              {{ t('少') }}
              <span v-for="c in [0, 1, 3, 6, 9]" :key="c" class="inline-block h-[10px] w-[10px] rounded-[8px]" :style="{ background: heatColor(c) }" />
              {{ t('多') }}
            </span>
          </div>
        </div>

        <!-- 外部贡献项目 -->
        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <h2 class="flex items-center gap-1.5 text-[13px] font-semibold"><Award :size="14" class="text-[var(--accent)]" /> {{ t('我贡献过的外部项目') }}</h2>
            <span class="text-[11px] text-[var(--muted)]">{{ t('按贡献量排序') }}</span>
          </div>
          <div class="divide-y divide-[var(--border)]">
            <div v-for="r in contrib.externalRepos" :key="r.nameWithOwner" class="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center">
              <img v-if="r.ownerAvatar" :src="r.ownerAvatar" class="h-8 w-8 shrink-0 rounded-[8px] border border-[var(--border)]" />
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <a :href="r.url" target="_blank" class="mono text-[13px] font-medium hover:text-[var(--accent)]">{{ r.nameWithOwner }}</a>
                  <span v-if="r.isArchived" class="pill pill-archived !text-[10px]">{{ t('归档') }}</span>
                  <span v-if="r.language" class="tag !text-[10px]">{{ r.language }}</span>
                </div>
                <p class="mt-0.5 line-clamp-1 text-[12px] text-[var(--muted)]">{{ r.description || t('（无描述）') }}</p>
                <div class="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--muted)]">
                  <span class="inline-flex items-center gap-1"><Star :size="11" /> {{ compactNumber(r.stars) }}</span>
                  <span class="inline-flex items-center gap-1"><GitFork :size="11" /> {{ compactNumber(r.forks) }}</span>
                  <span class="inline-flex items-center gap-1 text-[var(--accent)]"><GitCommitHorizontal :size="12" /> {{ r.commits }} commits</span>
                  <span v-if="r.prs" class="inline-flex items-center gap-1 text-[var(--accent)]"><GitPullRequest :size="12" /> {{ r.prs }} PR</span>
                  <span v-if="r.issues" class="inline-flex items-center gap-1"><CircleDot :size="12" /> {{ r.issues }} Issue</span>
                </div>
              </div>
              <button class="btn btn-sm shrink-0" @click="openActivity(r.nameWithOwner)">{{ t('查看贡献明细') }}</button>
            </div>
            <div v-if="!contrib.externalRepos.length" class="px-4 py-10 text-center text-[13px] text-[var(--muted)]">
              {{ t('这一年还没有给外部仓库贡献过内容') }}
            </div>
          </div>
        </div>

        <!-- 我的仓库贡献概览（外部之外） -->
        <div v-if="contrib.repos.filter((r: any) => !r.external).length" class="card overflow-hidden">
          <div class="border-b border-[var(--border)] px-4 py-3">
            <h2 class="text-[13px] font-semibold">{{ t('我自己的仓库（按贡献量）') }}</h2>
          </div>
          <div class="grid gap-0 divide-y divide-[var(--border)] sm:grid-cols-2 sm:divide-y-0">
            <div v-for="r in contrib.repos.filter((x: any) => !x.external).slice(0, 8)" :key="r.nameWithOwner" class="flex items-center justify-between gap-2 px-4 py-2.5 text-[12px]">
              <a :href="r.url" target="_blank" class="mono truncate hover:text-[var(--accent)]">{{ r.nameWithOwner }}</a>
              <span class="shrink-0 text-[var(--muted)]">{{ r.commits }} commits</span>
            </div>
          </div>
        </div>
      </template>
    </template>

    <!-- 组织与成员 -->
    <template v-else>
      <div v-if="orgsLoading" class="card p-10 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>
      <div v-else-if="orgs.length" class="space-y-4">
        <div v-for="org in orgs" :key="org.login" class="card overflow-hidden">
          <div class="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
            <img :src="org.avatar_url" class="h-9 w-9 rounded-[8px] border border-[var(--border)]" />
            <div class="min-w-0 flex-1">
              <a :href="org.html_url" target="_blank" class="text-[14px] font-semibold hover:text-[var(--accent)]">{{ org.login }}</a>
              <p class="line-clamp-1 text-[12px] text-[var(--muted)]">{{ org.description || t('（无描述）') }}</p>
            </div>
            <span class="pill"><Users :size="11" /> {{ t('{n} 名成员', { n: org.members.length }) }}</span>
          </div>
          <div class="flex flex-wrap gap-2 p-4">
            <a
              v-for="m in org.members"
              :key="m.login"
              :href="m.html_url"
              target="_blank"
              class="flex items-center gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] py-1 pl-1 pr-2.5 text-[12px] transition hover:border-[var(--border-strong)]"
            >
              <img :src="m.avatar_url" class="h-6 w-6 rounded-[8px]" />
              {{ m.login }}
            </a>
          </div>
        </div>
        <p class="text-[12px] text-[var(--muted)]">
          {{ t('说明：成员列表来自组织公开数据；若需要角色（Owner / Member）与团队归属，需在 GitHub 给令牌补充') }} <code class="mono text-[var(--accent)]">read:org</code> {{ t('权限。') }}
        </p>
      </div>
      <div v-else class="card p-10 text-center text-[13px] text-[var(--muted)]">{{ t('这个账号目前不属于任何组织') }}</div>
    </template>

    <!-- 贡献明细弹窗 -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="activityOpen" class="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <div class="absolute inset-0 bg-black/65 backdrop-blur-sm" @click="activityOpen = false" />
          <div class="card relative flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl">
            <div class="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
              <div class="min-w-0">
                <h3 class="mono text-[14px] font-semibold">{{ activityRepo }}</h3>
                <p v-if="activity?.repo" class="mt-1 line-clamp-1 text-[12px] text-[var(--muted)]">{{ activity.repo.description || t('（无描述）') }}</p>
                <div v-if="activity?.repo" class="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--muted)]">
                  <span class="inline-flex items-center gap-1"><Star :size="11" /> {{ activity.repo.stars }}</span>
                  <span class="inline-flex items-center gap-1"><GitFork :size="11" /> {{ activity.repo.forks }}</span>
                  <span v-if="activity.repo.language">{{ activity.repo.language }}</span>
                  <span v-if="activity.repo.license">{{ activity.repo.license }}</span>
                  <span>{{ t('最近推送 {date}', { date: formatDate(activity.repo.pushedAt) }) }}</span>
                </div>
              </div>
              <button class="btn btn-ghost btn-sm !border-transparent" @click="activityOpen = false"><X :size="15" /></button>
            </div>
            <div class="flex gap-1 border-b border-[var(--border)] px-5">
              <button
                v-for="t in [
                  { key: 'prs', label: 'Pull Requests', count: activity?.prs?.length || 0 },
                  { key: 'issues', label: 'Issues', count: activity?.issues?.length || 0 },
                ]"
                :key="t.key"
                class="relative px-2.5 pb-2.5 pt-3 text-[12px]"
                :class="activityTab === t.key ? 'text-[var(--text)]' : 'text-[var(--muted)]'"
                @click="activityTab = t.key as any"
              >
                {{ t.label }} <span class="mono ml-1 text-[11px] text-[var(--muted)]">{{ t.count }}</span>
                <span v-if="activityTab === t.key" class="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-[var(--accent)]" />
              </button>
            </div>
            <div class="flex-1 overflow-auto p-3">
              <div v-if="activityLoading" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>
              <template v-else-if="activity">
                <div class="space-y-1.5">
                  <a
                    v-for="it in (activityTab === 'prs' ? activity.prs : activity.issues)"
                    :key="it.number"
                    :href="it.url"
                    target="_blank"
                    class="block rounded-[8px] border border-[var(--border)] px-3.5 py-2.5 transition hover:border-[var(--border-strong)]"
                  >
                    <div class="flex items-start justify-between gap-3">
                      <span class="text-[13px] leading-snug">{{ it.title }}</span>
                      <span
                        class="pill shrink-0 !text-[10px]"
                        :class="it.mergedAt ? 'pill-active' : it.state === 'open' ? 'pill-maintaining' : 'pill-archived'"
                      >
                        {{ it.mergedAt ? t('已合并') : it.state === 'open' ? t('进行中') : t('已关闭') }}
                      </span>
                    </div>
                    <div class="mono mt-1.5 text-[11px] text-[var(--muted)]">
                      #{{ it.number }} · {{ t('创建于 {date}', { date: formatDate(it.createdAt) }) }}
                      <template v-if="it.mergedAt"> · {{ t('合并于 {date}', { date: formatDate(it.mergedAt) }) }}</template>
                    </div>
                  </a>
                  <div v-if="!(activityTab === 'prs' ? activity.prs : activity.issues).length" class="py-10 text-center text-[13px] text-[var(--muted)]">{{ t('暂无记录') }}</div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
