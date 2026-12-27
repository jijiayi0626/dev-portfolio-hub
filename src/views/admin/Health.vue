<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Info,
  Link2,
  RefreshCw,
  ShieldCheck,
  Pencil,
} from 'lucide-vue-next'
import { api } from '../../lib/api'
import { toast, toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

const { t } = useI18n()

type Group = {
  key: string
  label: string
  hint: string
  level: 'warn' | 'info'
  count: number
  projects: { id: number; slug: string; name: string }[]
}

type ProjectHealth = {
  id: number
  slug: string
  name: string
  score: number
  issues: string[]
  hasCover: boolean
  demo_url: string
  repo_url: string
}

const loading = ref(true)
const total = ref(0)
const avgScore = ref(100)
const totalWarnings = ref(0)
const totalInfos = ref(0)
const groups = ref<Group[]>([])
const projects = ref<ProjectHealth[]>([])

const checking = ref(false)
const linkResult = ref<any>(null)

const issueShort: Record<string, string> = {
  no_cover: '缺封面',
  thin_summary: '简介短',
  thin_description: '缺详情',
  no_tech: '无技术栈',
  no_repo: '无仓库',
  no_demo: '无演示',
  no_changelog: '无日志',
}

const HEALTHY_SCORE = 85

async function loadHealth() {
  loading.value = true
  try {
    const data = await api<{
      total: number
      avgScore: number
      totalWarnings: number
      totalInfos: number
      issueGroups: Group[]
      perProject: ProjectHealth[]
    }>('/api/admin/health')
    total.value = data.total
    avgScore.value = data.avgScore
    totalWarnings.value = data.totalWarnings
    totalInfos.value = data.totalInfos
    groups.value = data.issueGroups
    projects.value = data.perProject
  } catch (e) {
    toastError(e, t('加载巡检数据失败'))
  } finally {
    loading.value = false
  }
}

onMounted(loadHealth)

async function checkLinks() {
  checking.value = true
  try {
    const data = await api<{ checked: number; failing: number; truncated: boolean; results: any[]; checkedAt: string }>(
      '/api/admin/health/links',
      { method: 'POST', body: JSON.stringify({}) },
    )
    linkResult.value = data
    if (data.failing) toast(t('检查 {checked} 个链接，{failing} 个无法访问', { checked: data.checked, failing: data.failing }), 'error')
    else toast(t('检查 {checked} 个链接，全部可访问', { checked: data.checked }), 'success')
  } catch (e) {
    toastError(e, t('链接检测失败'))
  } finally {
    checking.value = false
  }
}

const warnGroups = computed(() => groups.value.filter((g) => g.level === 'warn'))
const infoGroups = computed(() => groups.value.filter((g) => g.level === 'info'))

function scoreColor(score: number) {
  if (score >= HEALTHY_SCORE) return 'var(--ok)'
  if (score >= 65) return 'var(--warn)'
  return 'var(--danger)'
}

function linkStatusMeta(r: any) {
  if (r.ok) return { text: String(r.status), tone: 'text-[var(--ok)]' }
  if (r.status === 403 || r.status === 429) return { text: t('{status} 可能反爬', { status: r.status }), tone: 'text-[var(--warn)]' }
  if (!r.status) return { text: r.error || t('无法访问'), tone: 'text-[var(--danger)]' }
  return { text: String(r.status), tone: 'text-[var(--danger)]' }
}

function hostOf(url: string) {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-semibold tracking-tight">{{ t('项目巡检') }}</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">
          {{ t('检查公开项目的封面、简介、技术栈与链接是否完整，找出需要补充的地方') }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <button class="btn" :disabled="loading" @click="loadHealth"><RefreshCw :size="14" :class="{ 'animate-spin': loading }" /> {{ t('刷新') }}</button>
        <button class="btn btn-primary" :disabled="checking" @click="checkLinks">
          <Link2 :size="14" /> {{ checking ? t('检测中…') : t('检查链接可达性') }}
        </button>
      </div>
    </div>

    <!-- 指标 -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="card p-4">
        <p class="eyebrow flex items-center gap-1.5"><ShieldCheck :size="11" /> {{ t('平均完整度') }}</p>
        <p class="mono mt-2.5 text-[26px] font-medium leading-none">
          {{ loading ? '—' : avgScore }}<span class="ml-0.5 text-[13px] text-[var(--muted)]">/100</span>
        </p>
      </div>
      <div class="card p-4">
        <p class="eyebrow">{{ t('巡检范围') }}</p>
        <p class="mono mt-2.5 text-[26px] font-medium leading-none">{{ loading ? '—' : total }}<span class="ml-1 text-[13px] text-[var(--muted)]">{{ t('个公开项目') }}</span></p>
      </div>
      <div class="card p-4">
        <p class="eyebrow flex items-center gap-1.5"><AlertTriangle :size="11" /> {{ t('需完善') }}</p>
        <p class="mono mt-2.5 text-[26px] font-medium leading-none" :style="{ color: totalWarnings ? 'var(--warn)' : undefined }">
          {{ loading ? '—' : totalWarnings }}<span class="ml-1 text-[13px] text-[var(--muted)]">{{ t('项') }}</span>
        </p>
      </div>
      <div class="card p-4">
        <p class="eyebrow flex items-center gap-1.5"><Info :size="11" /> {{ t('可选优化') }}</p>
        <p class="mono mt-2.5 text-[26px] font-medium leading-none">{{ loading ? '—' : totalInfos }}<span class="ml-1 text-[13px] text-[var(--muted)]">{{ t('项') }}</span></p>
      </div>
    </div>

    <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <!-- 左列：问题分组 + 链接检测 -->
      <div class="space-y-5">
        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
            <h2 class="text-[13px] font-semibold">{{ t('待完善项') }}</h2>
            <span class="mono text-[11px] text-[var(--muted)]">{{ t('{n} 类', { n: warnGroups.length + infoGroups.length }) }}</span>
          </div>

          <div v-if="loading" class="px-5 py-10 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>

          <div v-else-if="!groups.length" class="flex flex-col items-center gap-2.5 px-5 py-12 text-center">
            <CheckCircle2 :size="26" class="text-[var(--ok)]" />
            <p class="text-[14px] font-medium">{{ t('所有公开项目的信息都齐了') }}</p>
            <p class="text-[12.5px] text-[var(--muted)]">{{ t('可以点右上角再检查一下链接可达性。') }}</p>
          </div>

          <template v-else>
            <div
              v-for="g in [...warnGroups, ...infoGroups]"
              :key="g.key"
              class="border-b border-[var(--border)] px-5 py-4 last:border-b-0"
            >
              <div class="flex items-start gap-3">
                <span
                  class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                  :style="{ background: g.level === 'warn' ? 'var(--warn)' : 'var(--muted)' }"
                  aria-hidden="true"
                />
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 class="text-[13.5px] font-medium">{{ g.label }}</h3>
                    <span class="pill" :class="g.level === 'warn' ? 'pill-experiment' : 'pill-archived'">
                      {{ g.level === 'warn' ? t('建议完善') : t('可选') }} · {{ g.count }}
                    </span>
                  </div>
                  <p class="mt-1 text-[12px] leading-relaxed text-[var(--muted)]">{{ g.hint }}</p>
                  <div class="mt-2.5 flex flex-wrap gap-1.5">
                    <RouterLink
                      v-for="p in g.projects"
                      :key="p.id"
                      :to="`/admin/projects/${p.id}/edit`"
                      class="tag !border-[var(--border)] !bg-[var(--surface)] transition-colors hover:!border-[var(--accent)] hover:!text-[var(--accent)]"
                    >
                      {{ p.name }}
                    </RouterLink>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>

        <!-- 链接检测结果 -->
        <div v-if="linkResult" class="card overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
            <div class="flex items-center gap-2">
              <h2 class="text-[13px] font-semibold">{{ t('链接检测结果') }}</h2>
              <span class="mono text-[11px] text-[var(--muted)]">
                {{ t('检查 {a} 个 · 异常 {b} 个', { a: linkResult.checked, b: linkResult.failing }) }}
              </span>
            </div>
            <span class="mono text-[10.5px] text-[var(--muted)]">{{ t('从 Worker 发起请求，部分站点会拦截自动访问') }}</span>
          </div>
          <div class="overflow-x-auto">
            <table class="table min-w-[680px]">
              <thead>
                <tr>
                  <th>{{ t('项目') }}</th>
                  <th>{{ t('类型') }}</th>
                  <th>{{ t('地址') }}</th>
                  <th>{{ t('状态') }}</th>
                  <th class="text-right">{{ t('耗时') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in linkResult.results" :key="`${r.project_id}-${r.kind}-${r.url}`">
                  <td class="whitespace-nowrap">
                    <RouterLink :to="`/admin/projects/${r.project_id}/edit`" class="font-medium hover:text-[var(--accent)]">{{ r.name }}</RouterLink>
                  </td>
                  <td>
                    <span class="pill" :class="r.kind === 'demo' ? 'pill-active' : 'pill-archived'">{{ r.kind === 'demo' ? t('演示') : t('仓库') }}</span>
                  </td>
                  <td class="max-w-[260px]">
                    <a :href="r.url" target="_blank" rel="noopener" class="mono inline-flex max-w-full items-center gap-1 truncate text-[11.5px] text-[var(--muted)] hover:text-[var(--accent)]">
                      <span class="truncate">{{ hostOf(r.url) }}</span>
                      <ExternalLink :size="10" class="shrink-0" />
                    </a>
                  </td>
                  <td class="mono whitespace-nowrap text-[12px]" :class="linkStatusMeta(r).tone">{{ linkStatusMeta(r).text }}</td>
                  <td class="mono whitespace-nowrap text-right text-[11.5px] text-[var(--muted)]">{{ r.ms }} ms</td>
                </tr>
                <tr v-if="!linkResult.results.length">
                  <td colspan="5" class="py-8 text-center text-[13px] text-[var(--muted)]">{{ t('没有可检测的链接（公开项目都没有填写演示或仓库地址）') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- 右列：逐项目得分 -->
      <div class="card overflow-hidden">
        <div class="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <h2 class="text-[13px] font-semibold">{{ t('项目完整度') }}</h2>
          <span class="mono text-[11px] text-[var(--muted)]">{{ t('按得分升序') }}</span>
        </div>
        <div v-if="loading" class="px-5 py-10 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>
        <ul v-else class="max-h-[620px] divide-y divide-[var(--border)] overflow-y-auto">
          <li v-for="p in projects" :key="p.id" class="px-5 py-3">
            <div class="flex items-center gap-2">
              <RouterLink :to="`/admin/projects/${p.id}/edit`" class="min-w-0 flex-1 truncate text-[13px] font-medium hover:text-[var(--accent)]">
                {{ p.name }}
              </RouterLink>
              <span class="mono text-[12px] font-medium" :style="{ color: scoreColor(p.score) }">{{ p.score }}</span>
              <RouterLink :to="`/admin/projects/${p.id}/edit`" class="text-[var(--muted)] transition-colors hover:text-[var(--accent)]" :aria-label="t('编辑 {name}', { name: p.name })">
                <Pencil :size="12" />
              </RouterLink>
            </div>
            <div class="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div class="h-full rounded-full transition-[width] duration-500" :style="{ width: `${p.score}%`, background: scoreColor(p.score) }" />
            </div>
            <div v-if="p.issues.length" class="mt-2 flex flex-wrap gap-1">
              <span v-for="k in p.issues" :key="k" class="tag !px-1.5 !py-0 !text-[10px]">{{ issueShort[k] ? t(issueShort[k]) : k }}</span>
            </div>
            <p v-else class="mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--ok)]"><CheckCircle2 :size="11" /> {{ t('完整') }}</p>
          </li>
          <li v-if="!projects.length" class="px-5 py-10 text-center text-[13px] text-[var(--muted)]">{{ t('暂无公开项目') }}</li>
        </ul>
      </div>
    </div>
  </div>
</template>
