<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { FolderGit2, Globe2, Lock, Pin, Plus, Github, Cloud, Sparkles, History } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { relativeTime, statusLabel } from '../../lib/format'

const stats = ref({ total: 0, public: 0, private: 0, pinned: 0 })
const projects = ref<any[]>([])
const logs = ref<any[]>([])
const loading = ref(true)

onMounted(async () => {
  try {
    const [p, a] = await Promise.all([api('/api/admin/projects'), api('/api/admin/audit?limit=8')])
    stats.value = p.stats
    projects.value = p.list.slice(0, 6)
    logs.value = a.list
  } finally {
    loading.value = false
  }
})

const cards = [
  { key: 'total', label: '项目总数', icon: FolderGit2, color: 'var(--accent)' },
  { key: 'public', label: '对外公开', icon: Globe2, color: 'var(--ok)' },
  { key: 'private', label: '仅后台可见', icon: Lock, color: 'var(--warn)' },
  { key: 'pinned', label: '置顶项目', icon: Pin, color: 'var(--accent-2)' },
] as const
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[20px] font-semibold tracking-tight">概览</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">这里是你的项目与外部资源的控制台</p>
      </div>
      <RouterLink to="/admin/projects/new" class="btn btn-primary"><Plus :size="14" /> 新建项目</RouterLink>
    </div>

    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div v-for="c in cards" :key="c.key" class="card p-4">
        <div class="flex items-center gap-2 text-[12px] text-[var(--muted)]">
          <component :is="c.icon" :size="13" :style="{ color: c.color }" /> {{ c.label }}
        </div>
        <div class="mono mt-2 text-[26px] font-semibold">{{ (stats as any)[c.key] }}</div>
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-3">
      <RouterLink to="/admin/github" class="card card-hover flex items-center gap-3 p-4">
        <div class="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)]"><Github :size="16" class="text-[var(--accent)]" /></div>
        <div><div class="text-[13px] font-medium">GitHub 管理</div><div class="text-[12px] text-[var(--muted)]">仓库、贡献与成员</div></div>
      </RouterLink>
      <RouterLink to="/admin/cloudflare" class="card card-hover flex items-center gap-3 p-4">
        <div class="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)]"><Cloud :size="16" class="text-[var(--accent)]" /></div>
        <div><div class="text-[13px] font-medium">Cloudflare</div><div class="text-[12px] text-[var(--muted)]">Workers、Pages、DNS</div></div>
      </RouterLink>
      <RouterLink to="/admin/ai" class="card card-hover flex items-center gap-3 p-4">
        <div class="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)]"><Sparkles :size="16" class="text-[var(--accent)]" /></div>
        <div><div class="text-[13px] font-medium">MCP 与 AI</div><div class="text-[12px] text-[var(--muted)]">模型配置与 MCP 服务</div></div>
      </RouterLink>
    </div>

    <div class="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
      <div class="card overflow-hidden">
        <div class="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 class="text-[13px] font-semibold">最近更新的项目</h2>
          <RouterLink to="/admin/projects" class="text-[12px] text-[var(--accent)] hover:underline">全部项目</RouterLink>
        </div>
        <div v-if="loading" class="p-6 text-[13px] text-[var(--muted)]">加载中…</div>
        <table v-else class="table">
          <thead><tr><th>项目</th><th>可见性</th><th>状态</th><th>更新时间</th></tr></thead>
          <tbody>
            <tr v-for="p in projects" :key="p.id">
              <td>
                <RouterLink :to="`/admin/projects/${p.id}/edit`" class="font-medium hover:text-[var(--accent)]">{{ p.name }}</RouterLink>
                <div class="mono text-[11px] text-[var(--muted)]">/{{ p.slug }}</div>
              </td>
              <td>
                <span class="pill" :class="p.visibility === 'public' ? 'pill-active' : 'pill-experiment'">{{ p.visibility === 'public' ? '公开' : '私有' }}</span>
              </td>
              <td class="text-[12px] text-[var(--text-2)]">{{ statusLabel(p.status) }}</td>
              <td class="text-[12px] text-[var(--muted)]">{{ relativeTime(p.updated_at) }}</td>
            </tr>
            <tr v-if="!projects.length"><td colspan="4" class="py-8 text-center text-[13px] text-[var(--muted)]">还没有项目，去新建一个吧。</td></tr>
          </tbody>
        </table>
      </div>

      <div class="card overflow-hidden">
        <div class="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
          <History :size="13" class="text-[var(--muted)]" />
          <h2 class="text-[13px] font-semibold">最近操作</h2>
        </div>
        <ul class="max-h-[330px] divide-y divide-[var(--border)] overflow-auto">
          <li v-for="l in logs" :key="l.id" class="flex items-start gap-2.5 px-4 py-2.5">
            <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)] opacity-70" />
            <div class="min-w-0">
              <div class="mono truncate text-[12px]">{{ l.action }}</div>
              <div class="truncate text-[11px] text-[var(--muted)]">{{ l.actor }} · {{ relativeTime(l.created_at) }}</div>
            </div>
          </li>
          <li v-if="!logs.length" class="px-4 py-8 text-center text-[13px] text-[var(--muted)]">暂无记录</li>
        </ul>
      </div>
    </div>
  </div>
</template>
