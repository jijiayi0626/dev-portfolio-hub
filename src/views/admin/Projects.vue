<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Plus, Search, Pencil, Trash2, ExternalLink, Pin } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { relativeTime, statusLabel } from '../../lib/format'
import { toast, toastError } from '../../lib/toast'

const loading = ref(true)
const list = ref<any[]>([])
const q = ref('')
const visibility = ref('')

async function load() {
  loading.value = true
  try {
    const data = await api<{ list: any[] }>('/api/admin/projects')
    list.value = data.list
  } catch (e) {
    toastError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

const filtered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  return list.value.filter((p) => {
    if (visibility.value && p.visibility !== visibility.value) return false
    if (kw && !`${p.name} ${p.slug} ${p.summary}`.toLowerCase().includes(kw)) return false
    return true
  })
})

async function remove(p: any) {
  if (!confirm(`确定删除项目「${p.name}」吗？它的更新日志也会一起删除，且不可恢复。`)) return
  try {
    await api(`/api/admin/projects/${p.id}`, { method: 'DELETE' })
    toast('已删除', 'success')
    load()
  } catch (e) {
    toastError(e)
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[20px] font-semibold tracking-tight">项目管理</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">公开项目会出现在前台，私有项目只在后台可见</p>
      </div>
      <RouterLink to="/admin/projects/new" class="btn btn-primary"><Plus :size="14" /> 新建项目</RouterLink>
    </div>

    <div class="flex flex-col gap-2.5 sm:flex-row">
      <div class="relative flex-1">
        <Search :size="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
        <input v-model="q" class="input !pl-9" placeholder="搜索名称或 slug…" />
      </div>
      <select v-model="visibility" class="select sm:!w-[150px]">
        <option value="">全部可见性</option>
        <option value="public">公开</option>
        <option value="private">私有</option>
      </select>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table">
          <thead>
            <tr>
              <th>项目</th>
              <th>可见性</th>
              <th>状态</th>
              <th>Star</th>
              <th>更新时间</th>
              <th class="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in filtered" :key="p.id">
              <td class="min-w-[220px]">
                <div class="flex items-center gap-1.5">
                  <Pin v-if="p.pinned" :size="12" class="text-[var(--accent)]" />
                  <RouterLink :to="`/admin/projects/${p.id}/edit`" class="font-medium hover:text-[var(--accent)]">{{ p.name }}</RouterLink>
                </div>
                <div class="mono text-[11px] text-[var(--muted)]">/{{ p.slug }}</div>
              </td>
              <td>
                <span class="pill" :class="p.visibility === 'public' ? 'pill-active' : 'pill-experiment'">{{ p.visibility === 'public' ? '公开' : '私有' }}</span>
              </td>
              <td>
                <span class="pill" :class="`pill-${p.status}`"><span class="pill-dot" />{{ statusLabel(p.status) }}</span>
              </td>
              <td class="mono text-[12px]">{{ p.stars || 0 }}</td>
              <td class="whitespace-nowrap text-[12px] text-[var(--muted)]">{{ relativeTime(p.updated_at) }}</td>
              <td>
                <div class="flex justify-end gap-1.5">
                  <a v-if="p.visibility === 'public'" :href="`/project/${p.slug}`" target="_blank" class="btn btn-sm btn-ghost" title="查看前台"><ExternalLink :size="13" /></a>
                  <RouterLink :to="`/admin/projects/${p.id}/edit`" class="btn btn-sm"><Pencil :size="12" /> 编辑</RouterLink>
                  <button class="btn btn-sm btn-danger" @click="remove(p)"><Trash2 :size="12" /></button>
                </div>
              </td>
            </tr>
            <tr v-if="loading"><td colspan="6" class="py-10 text-center text-[13px] text-[var(--muted)]">加载中…</td></tr>
            <tr v-else-if="!filtered.length"><td colspan="6" class="py-10 text-center text-[13px] text-[var(--muted)]">没有匹配的项目</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
