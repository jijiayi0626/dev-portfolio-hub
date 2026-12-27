<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  FolderGit2,
  Pin,
  Plus,
  Github,
  Cloud,
  Sparkles,
  History,
  Image as ImageIcon,
  ScrollText,
  ArrowRight,
  Command,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-vue-next'
import { api } from '../../lib/api'
import { formatBytes, formatDate, relativeTime, statusLabel } from '../../lib/format'
import { toastError } from '../../lib/toast'
import { openPalette } from '../../lib/ui'
import { useI18n } from '../../lib/i18n'

const { t } = useI18n()

const loading = ref(true)
const data = ref<any>(null)

onMounted(async () => {
  try {
    data.value = await api('/api/admin/overview')
  } catch (e) {
    toastError(e, t('读取概览失败'))
  } finally {
    loading.value = false
  }
})

const stats = computed(() => data.value?.stats || { total: 0, public: 0, private: 0, pinned: 0, changelogs: 0, assets: 0, assetBytes: 0, audit: 0 })

const cards = computed(() => [
  {
    key: 'total',
    label: t('项目总数'),
    value: stats.value.total,
    sub: t('公开 {n} · 私有 {n2} · Fork {n3}', { n: stats.value.public, n2: stats.value.private, n3: stats.value.fork ?? 0 }),
    icon: FolderGit2,
    color: 'var(--accent)',
    to: '/admin/projects',
  },
  {
    key: 'changelogs',
    label: t('更新日志'),
    value: stats.value.changelogs,
    sub: t('跨项目累计条目'),
    icon: History,
    color: 'var(--info)',
    to: '/admin/changelogs',
  },
  {
    key: 'assets',
    label: t('媒体文件'),
    value: stats.value.assets,
    sub: t('占用 {size}', { size: formatBytes(stats.value.assetBytes) }),
    icon: ImageIcon,
    color: 'var(--purple)',
    to: '/admin/assets',
  },
  {
    key: 'pinned',
    label: t('置顶项目'),
    value: stats.value.pinned,
    sub: t('累计 {n} 条操作记录', { n: stats.value.audit }),
    icon: Pin,
    color: 'var(--ok)',
    to: '/admin/projects',
  },
])

const statusColor: Record<string, string> = {
  active: 'var(--ok)',
  maintaining: 'var(--accent)',
  archived: 'var(--muted)',
  experiment: 'var(--warn)',
}

const statusTotal = computed(() => (data.value?.statusDist || []).reduce((s: number, d: any) => s + d.count, 0))

const maxTech = computed(() => Math.max(1, ...((data.value?.topTech || []).map((t: any) => t.count) as number[])))

const quickLinks = [
  { to: '/admin/github', label: t('GitHub 管理'), desc: t('仓库、贡献与组织'), icon: Github, color: 'var(--text)' },
  { to: '/admin/cloudflare', label: 'Cloudflare', desc: t('Worker/Pages/DNS 总览'), icon: Cloud, color: 'var(--accent)' },
  { to: '/admin/ai', label: t('MCP 与 AI'), desc: t('模型配置与工具'), icon: Sparkles, color: 'var(--purple)' },
  { to: '/admin/assets', label: t('媒体库'), desc: t('R2 图片资源'), icon: ImageIcon, color: 'var(--info)' },
  { to: '/admin/health', label: t('项目巡检'), desc: t('完整度与链接检测'), icon: ShieldCheck, color: 'var(--warn)' },
]

</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-semibold tracking-tight">{{ t('概览') }}</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">{{ t('项目、内容与外部资源的整体状态') }}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="btn" @click="openPalette"><Command :size="14" /> {{ t('命令面板') }} <span class="kbd ml-1">⌘K</span></button>
        <RouterLink to="/admin/projects/new" class="btn btn-primary"><Plus :size="14" /> {{ t('新建项目') }}</RouterLink>
      </div>
    </div>

    <!-- 指标卡 -->
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <RouterLink
        v-for="c in cards"
        :key="c.key"
        :to="c.to"
        class="card card-hover group p-4"
      >
        <div class="flex items-start justify-between">
          <span class="flex h-9 w-9 items-center justify-center rounded-[8px]" :style="{ background: `color-mix(in srgb, ${c.color} 13%, transparent)`, color: c.color }">
            <component :is="c.icon" :size="16" />
          </span>
          <ArrowUpRight :size="14" class="text-[var(--border-strong)] transition-colors group-hover:text-[var(--muted)]" />
        </div>
        <div class="mt-3.5 text-[12px] text-[var(--muted)]">{{ c.label }}</div>
        <div class="mono mt-1 text-[28px] font-semibold leading-none tracking-tight">
          <span v-if="loading" class="inline-block h-7 w-14 animate-pulse rounded-[6px] bg-[var(--surface-2)]" />
          <template v-else>{{ c.value }}</template>
        </div>
        <div class="mt-2 text-[11.5px] text-[var(--muted)]">{{ c.sub }}</div>
      </RouterLink>
    </div>

    <!-- 分布 -->
    <div class="grid items-start gap-4 lg:grid-cols-2">
      <div class="card p-5">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-[13px] font-semibold">{{ t('项目状态分布') }}</h2>
          <span class="mono text-[11px] text-[var(--muted)]">{{ t('{n} 个项目', { n: statusTotal }) }}</span>
        </div>
        <div v-if="loading" class="h-2.5 animate-pulse rounded-full bg-[var(--surface-2)]" />
        <template v-else>
          <div class="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div
              v-for="d in data?.statusDist || []"
              v-show="d.count > 0"
              :key="d.status"
              class="h-full first:rounded-l-full last:rounded-r-full"
              :style="{ width: `${(d.count / Math.max(1, statusTotal)) * 100}%`, background: statusColor[d.status] }"
            />
          </div>
          <div class="mt-4 grid grid-cols-2 gap-2.5">
            <div v-for="d in data?.statusDist || []" :key="d.status" class="card-sub flex items-center gap-2.5 px-3 py-2.5">
              <span class="h-2 w-2 shrink-0 rounded-full" :style="{ background: statusColor[d.status] }" />
              <span class="flex-1 text-[12.5px] text-[var(--text-2)]">{{ statusLabel(d.status) }}</span>
              <span class="mono text-[13px] font-semibold">{{ d.count }}</span>
            </div>
          </div>
        </template>
      </div>

      <div class="card p-5">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-[13px] font-semibold">{{ t('技术栈 Top') }}</h2>
          <span class="mono text-[11px] text-[var(--muted)]">{{ t('按项目数') }}</span>
        </div>
        <div v-if="loading" class="space-y-3">
          <div v-for="i in 4" :key="i" class="h-4 animate-pulse rounded bg-[var(--surface-2)]" />
        </div>
        <div v-else-if="data?.topTech?.length" class="space-y-3">
          <div v-for="t in data.topTech" :key="t.name" class="flex items-center gap-3">
            <span class="w-[118px] shrink-0 truncate text-[12px] text-[var(--text-2)]" :title="t.name">{{ t.name }}</span>
            <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div class="h-full rounded-full bg-[var(--accent)]" :style="{ width: `${(t.count / maxTech) * 100}%` }" />
            </div>
            <span class="mono w-5 text-right text-[11px] text-[var(--muted)]">{{ t.count }}</span>
          </div>
        </div>
        <div v-else class="py-6 text-center text-[12px] text-[var(--muted)]">{{ t('还没有技术栈标签') }}</div>
      </div>
    </div>

    <!-- 最近数据 -->
    <div class="grid items-start gap-4 xl:grid-cols-[1.5fr_1fr]">
      <div class="space-y-4">
        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <h2 class="text-[13px] font-semibold">{{ t('最近更新的项目') }}</h2>
            <RouterLink to="/admin/projects" class="inline-flex items-center gap-1 text-[12px] text-[var(--accent)] hover:underline">{{ t('全部项目') }} <ArrowRight :size="12" /></RouterLink>
          </div>
          <div v-if="loading" class="p-6 text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>
          <div v-else class="overflow-x-auto">
            <table class="table">
              <thead><tr><th>{{ t('项目') }}</th><th>{{ t('可见性') }}</th><th>{{ t('状态') }}</th><th>{{ t('更新时间') }}</th></tr></thead>
              <tbody>
                <tr v-for="p in data?.recentProjects || []" :key="p.id">
                  <td>
                    <RouterLink :to="`/admin/projects/${p.id}/edit`" class="font-medium hover:text-[var(--accent)]">{{ p.name }}</RouterLink>
                    <div class="mono text-[11px] text-[var(--muted)]">/{{ p.slug }}</div>
                  </td>
                  <td>
                    <span class="pill" :class="p.visibility === 'public' ? 'pill-active' : 'pill-experiment'">{{ p.visibility === 'public' ? t('公开') : t('私有') }}</span>
                  </td>
                  <td class="text-[12px] text-[var(--text-2)]">{{ statusLabel(p.status) }}</td>
                  <td class="whitespace-nowrap text-[12px] text-[var(--muted)]">{{ relativeTime(p.updated_at) }}</td>
                </tr>
                <tr v-if="!(data?.recentProjects || []).length"><td colspan="4" class="py-8 text-center text-[13px] text-[var(--muted)]">{{ t('还没有项目，去新建一个吧。') }}</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div class="flex items-center gap-2">
              <History :size="14" class="text-[var(--muted)]" />
              <h2 class="text-[13px] font-semibold">{{ t('最近更新日志') }}</h2>
            </div>
            <RouterLink to="/admin/changelogs" class="inline-flex items-center gap-1 text-[12px] text-[var(--accent)] hover:underline">{{ t('全部日志') }} <ArrowRight :size="12" /></RouterLink>
          </div>
          <ul v-if="(data?.recentLogs || []).length" class="divide-y divide-[var(--border)]">
            <li v-for="l in data.recentLogs" :key="l.id" class="flex items-start gap-3 px-4 py-3">
              <span class="mono w-[86px] shrink-0 pt-0.5 text-[11px] text-[var(--muted)]">{{ formatDate(l.released_at) }}</span>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-[13px] font-medium">{{ l.title || l.version || t('更新') }}</span>
                  <span v-if="l.version" class="tag">{{ l.version }}</span>
                </div>
                <p class="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[var(--muted)]">{{ l.content }}</p>
                <RouterLink :to="`/admin/projects/${l.project_id}/edit`" class="mt-1.5 inline-block text-[11.5px] text-[var(--accent)] hover:underline">{{ l.project_name }}</RouterLink>
              </div>
            </li>
          </ul>
          <div v-else class="px-4 py-8 text-center text-[13px] text-[var(--muted)]">{{ t('还没有更新日志') }}</div>
        </div>
      </div>

      <div class="space-y-4">
        <div class="card overflow-hidden">
          <div class="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div class="flex items-center gap-2">
              <ScrollText :size="14" class="text-[var(--muted)]" />
              <h2 class="text-[13px] font-semibold">{{ t('最近操作') }}</h2>
            </div>
            <RouterLink to="/admin/logs" class="inline-flex items-center gap-1 text-[12px] text-[var(--accent)] hover:underline">{{ t('查看日志') }} <ArrowRight :size="12" /></RouterLink>
          </div>
          <ul class="max-h-[320px] divide-y divide-[var(--border)] overflow-auto">
            <li v-for="l in data?.recentAudit || []" :key="l.id" class="flex items-start gap-2.5 px-4 py-2.5">
              <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
              <div class="min-w-0 flex-1">
                <div class="mono truncate text-[12px]">{{ l.action }}</div>
                <div class="truncate text-[11px] text-[var(--muted)]">{{ l.actor }} · {{ relativeTime(l.created_at) }}</div>
              </div>
            </li>
            <li v-if="!(data?.recentAudit || []).length" class="px-4 py-8 text-center text-[13px] text-[var(--muted)]">{{ t('暂无记录') }}</li>
          </ul>
        </div>

        <div class="card overflow-hidden">
          <div class="border-b border-[var(--border)] px-4 py-3">
            <h2 class="text-[13px] font-semibold">{{ t('快捷入口') }}</h2>
          </div>
          <div class="grid grid-cols-2 gap-2 p-3">
            <RouterLink
              v-for="q in quickLinks"
              :key="q.to"
              :to="q.to"
              class="card-sub flex flex-col gap-2 p-3 transition-colors hover:border-[var(--border-strong)]"
            >
              <component :is="q.icon" :size="15" :style="{ color: q.color }" />
              <div>
                <div class="text-[12.5px] font-medium">{{ q.label }}</div>
                <div class="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">{{ q.desc }}</div>
              </div>
            </RouterLink>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
