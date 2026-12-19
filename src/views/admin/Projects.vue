<script setup lang="ts">
import { computed, onMounted, ref, watch, watchEffect } from 'vue'
import { Plus, Search, Pencil, Trash2, ExternalLink, Pin, PinOff, X, GitFork } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { CATEGORY_OPTIONS, categoryLabel, isForkProject, relativeTime, statusLabel, upstreamName } from '../../lib/format'
import { toast, toastError } from '../../lib/toast'

const loading = ref(true)
const list = ref<any[]>([])
const q = ref('')
const visibility = ref('')
const source = ref('')
const categoryFilter = ref('')
const selected = ref<Set<number>>(new Set())
const busy = ref(false)
const selectAllEl = ref<HTMLInputElement | null>(null)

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
    if (categoryFilter.value && p.category !== categoryFilter.value) return false
    if (source.value === 'fork' && !isForkProject(p)) return false
    if (source.value === 'original' && isForkProject(p)) return false
    if (kw && !`${p.name} ${p.slug} ${p.summary}`.toLowerCase().includes(kw)) return false
    return true
  })
})

watch([q, visibility, source, categoryFilter], () => {
  selected.value = new Set()
})

watchEffect(() => {
  if (selectAllEl.value) {
    selectAllEl.value.indeterminate = selected.value.size > 0 && selected.value.size < filtered.value.length
  }
})

const allChecked = computed(() => filtered.value.length > 0 && filtered.value.every((p) => selected.value.has(p.id)))

function toggle(id: number) {
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selected.value = next
}

function toggleAll() {
  if (allChecked.value) selected.value = new Set()
  else selected.value = new Set(filtered.value.map((p) => p.id))
}

async function sendBatch(action: string, value?: string, ids?: number[], confirmText?: string, successText?: string) {
  const target = ids?.length ? ids : Array.from(selected.value)
  if (!target.length) return
  if (confirmText && !confirm(confirmText)) return
  busy.value = true
  try {
    await api('/api/admin/projects/batch', {
      method: 'POST',
      body: JSON.stringify({ action, value, ids: target }),
    })
    toast(successText || `已更新 ${target.length} 个项目`, 'success')
    if (!ids) selected.value = new Set()
    await load()
  } catch (e) {
    toastError(e, '操作失败')
  } finally {
    busy.value = false
  }
}

function batchDelete() {
  sendBatch(
    'delete',
    undefined,
    undefined,
    `确定删除选中的 ${selected.value.size} 个项目吗？它们的更新日志也会一起删除，且不可恢复。`,
    '已删除选中的项目',
  )
}

async function remove(p: any) {
  if (!confirm(`确定删除项目「${p.name}」吗？它的更新日志也会一起删除，且不可恢复。`)) return
  try {
    await api(`/api/admin/projects/${p.id}`, { method: 'DELETE' })
    toast('已删除', 'success')
    selected.value.delete(p.id)
    load()
  } catch (e) {
    toastError(e)
  }
}

function onBatchSelect(action: string, e: Event) {
  const el = e.target as HTMLSelectElement
  const value = el.value
  el.value = ''
  if (value) sendBatch(action, value)
}

function togglePin(p: any) {
  sendBatch(
    p.pinned ? 'unpin' : 'pin',
    undefined,
    [p.id],
    undefined,
    p.pinned ? `已取消置顶「${p.name}」` : `已置顶「${p.name}」`,
  )
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-semibold tracking-tight">项目管理</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">公开项目会出现在前台，私有项目只在后台可见；支持批量修改可见性、状态与置顶</p>
      </div>
      <RouterLink to="/admin/projects/new" class="btn btn-primary"><Plus :size="14" /> 新建项目</RouterLink>
    </div>

    <div class="flex flex-col gap-2.5 sm:flex-row">
      <div class="relative flex-1">
        <Search :size="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
        <input v-model="q" class="input !pl-9" placeholder="搜索名称或 slug…" />
      </div>
      <select v-model="visibility" class="select sm:!w-[136px]">
        <option value="">全部可见性</option>
        <option value="public">公开</option>
        <option value="private">私有</option>
      </select>
      <select v-model="source" class="select sm:!w-[136px]">
        <option value="">全部来源</option>
        <option value="original">原创</option>
        <option value="fork">Fork 二开</option>
      </select>
      <select v-model="categoryFilter" class="select sm:!w-[150px]">
        <option value="">全部分类</option>
        <option v-for="c in CATEGORY_OPTIONS" :key="c.value" :value="c.value">{{ c.label }}</option>
      </select>
    </div>

    <!-- 批量操作条 -->
    <Transition name="fade">
      <div
        v-if="selected.size"
        class="flex flex-wrap items-center gap-2 rounded-[10px] border border-[color-mix(in_srgb,var(--accent)_30%,var(--border))] bg-[var(--accent-soft)] px-3.5 py-2.5"
      >
        <span class="text-[13px] font-medium">已选 {{ selected.size }} 项</span>
        <button class="btn btn-ghost btn-sm" @click="selected = new Set()"><X :size="12" /> 取消选择</button>
        <span class="mx-1 hidden h-4 w-px bg-[var(--border-strong)] sm:inline" />
        <button class="btn btn-sm" :disabled="busy" @click="sendBatch('visibility', 'public')">设为公开</button>
        <button class="btn btn-sm" :disabled="busy" @click="sendBatch('visibility', 'private')">设为私有</button>
        <button class="btn btn-sm" :disabled="busy" @click="sendBatch('pin')"><Pin :size="12" /> 置顶</button>
        <button class="btn btn-sm" :disabled="busy" @click="sendBatch('unpin')"><PinOff :size="12" /> 取消置顶</button>
        <select class="select !h-[30px] !w-[112px] !py-1 !text-[12px]" :disabled="busy" value="" @change="onBatchSelect('status', $event)">
          <option value="">改状态…</option>
          <option value="active">活跃开发</option>
          <option value="maintaining">维护中</option>
          <option value="archived">已归档</option>
          <option value="experiment">实验性</option>
        </select>
        <select class="select !h-[30px] !w-[128px] !py-1 !text-[12px]" :disabled="busy" value="" @change="onBatchSelect('category', $event)">
          <option value="">改分类…</option>
          <option v-for="c in CATEGORY_OPTIONS" :key="c.value" :value="c.value">{{ c.label }}</option>
          <option value="__clear">未分类</option>
        </select>
        <button class="btn btn-sm btn-danger ml-auto" :disabled="busy" @click="batchDelete"><Trash2 :size="12" /> 删除</button>
      </div>
    </Transition>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table min-w-[760px]">
          <thead>
            <tr>
              <th class="w-[38px] !pr-0">
                <input ref="selectAllEl" type="checkbox" class="h-3.5 w-3.5 cursor-pointer" :checked="allChecked" aria-label="全选" @change="toggleAll" />
              </th>
              <th>项目</th>
              <th>可见性</th>
              <th>状态</th>
              <th>Star</th>
              <th>更新时间</th>
              <th class="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in filtered" :key="p.id" :class="{ '!bg-[var(--accent-soft)]': selected.has(p.id) }">
              <td class="!pr-0">
                <input type="checkbox" class="h-3.5 w-3.5 cursor-pointer" :checked="selected.has(p.id)" :aria-label="`选择 ${p.name}`" @change="toggle(p.id)" />
              </td>
              <td class="min-w-[220px]">
                <div class="flex items-center gap-1.5">
                  <button
                    class="rounded-[5px] p-0.5 transition-colors hover:bg-[var(--surface-2)]"
                    :title="p.pinned ? '取消置顶' : '置顶'"
                    :aria-label="p.pinned ? '取消置顶' : '置顶'"
                    :disabled="busy"
                    @click="togglePin(p)"
                  >
                    <Pin :size="12" :class="p.pinned ? 'text-[var(--accent)]' : 'text-[var(--border-strong)]'" />
                  </button>
                  <RouterLink :to="`/admin/projects/${p.id}/edit`" class="font-medium hover:text-[var(--accent)]">{{ p.name }}</RouterLink>
                  <span
                    v-if="isForkProject(p)"
                    class="tag !gap-1 !px-1.5 !py-0 !text-[10px]"
                    :title="`Fork 自 ${upstreamName(p.upstream_repo)}`"
                  >
                    <GitFork :size="9" /> Fork
                  </span>
                </div>
                <div class="mono text-[11px] text-[var(--muted)]">
                  /{{ p.slug }}
                  <span v-if="categoryLabel(p.category)" class="font-sans tracking-normal"> · {{ categoryLabel(p.category) }}</span>
                </div>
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
            <tr v-if="loading"><td colspan="7" class="py-10 text-center text-[13px] text-[var(--muted)]">加载中…</td></tr>
            <tr v-else-if="!filtered.length"><td colspan="7" class="py-10 text-center text-[13px] text-[var(--muted)]">没有匹配的项目</td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <p class="text-[12px] text-[var(--muted)]">共 {{ filtered.length }} / {{ list.length }} 个项目 · 置顶项目会按排序值出现在前台列表最前</p>
  </div>
</template>
