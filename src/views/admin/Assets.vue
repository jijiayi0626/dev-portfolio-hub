<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Upload, Trash2, Copy, ExternalLink, Image as ImageIcon, RefreshCw, Loader2, FolderGit2, Check } from 'lucide-vue-next'
import { api, uploadImage } from '../../lib/api'
import { formatBytes, relativeTime } from '../../lib/format'
import { toast, toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

const { t } = useI18n()

const list = ref<any[]>([])
const cursor = ref('')
const loading = ref(true)
const loadingMore = ref(false)
const uploading = ref(false)
const q = ref('')
const fileEl = ref<HTMLInputElement | null>(null)
const copiedKey = ref('')

async function load(more = false) {
  if (more) loadingMore.value = true
  else loading.value = true
  try {
    const d = await api<{ list: any[]; cursor: string }>(
      `/api/admin/assets${more && cursor.value ? `?cursor=${encodeURIComponent(cursor.value)}` : ''}`,
    )
    list.value = more ? [...list.value, ...d.list] : d.list
    cursor.value = d.cursor || ''
  } catch (e) {
    toastError(e, t('读取媒体库失败'))
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}
onMounted(() => load())

const filtered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  if (!kw) return list.value
  return list.value.filter(
    (it) => it.key.toLowerCase().includes(kw) || it.refs.some((r: any) => r.name.toLowerCase().includes(kw)),
  )
})

const totalBytes = computed(() => list.value.reduce((s, it) => s + (it.size || 0), 0))
const refCount = computed(() => list.value.filter((it) => it.refs.length > 0).length)

async function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files || [])
  if (!files.length) return
  uploading.value = true
  let ok = 0
  for (const f of files) {
    if (!f.type.startsWith('image/')) {
      toast(t('{name} 不是图片，已跳过', { name: f.name }), 'error')
      continue
    }
    if (f.size > 5 * 1024 * 1024) {
      toast(t('{name} 超过 5MB，已跳过', { name: f.name }), 'error')
      continue
    }
    try {
      await uploadImage(f)
      ok++
    } catch (err) {
      toastError(err, t('{name} 上传失败', { name: f.name }))
    }
  }
  uploading.value = false
  input.value = ''
  if (ok) {
    toast(t('已上传 {n} 张图片', { n: ok }), 'success')
    await load()
  }
}

async function copy(item: any) {
  try {
    await navigator.clipboard.writeText(location.origin + item.url)
    copiedKey.value = item.key
    toast(t('图片链接已复制'), 'success')
    setTimeout(() => {
      if (copiedKey.value === item.key) copiedKey.value = ''
    }, 1500)
  } catch {
    toast(t('复制失败，请手动复制链接'), 'error')
  }
}

async function remove(item: any) {
  const warn = item.refs.length
    ? t('这张图片仍被 {n} 个项目引用（{names}），删除后这些项目将显示不出该图。', { n: item.refs.length, names: item.refs.map((r: any) => r.name).join(', ') })
    : t('确定删除这张图片吗？')
  if (!confirm(`${warn}\n\n${t('此操作不可恢复。')}`)) return
  try {
    const path = item.key.split('/').map(encodeURIComponent).join('/')
    await api(`/api/admin/assets/${path}`, { method: 'DELETE' })
    toast(t('已删除'), 'success')
    list.value = list.value.filter((it) => it.key !== item.key)
  } catch (e) {
    toastError(e, t('删除失败'))
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-semibold tracking-tight">{{ t('媒体库') }}</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">{{ t('项目封面与图库都存放在 R2，通过 Worker 代理访问，桶本身不公开') }}</p>
      </div>
      <div class="flex gap-2">
        <button class="btn" :disabled="loading" @click="load()"><RefreshCw :size="14" :class="{ 'animate-spin': loading }" /> {{ t('刷新') }}</button>
        <button class="btn btn-primary" :disabled="uploading" @click="fileEl?.click()">
          <Loader2 v-if="uploading" :size="14" class="animate-spin" />
          <Upload v-else :size="14" />
          {{ uploading ? t('上传中…') : t('上传图片') }}
        </button>
        <input ref="fileEl" type="file" accept="image/*" multiple class="hidden" @change="onPick" />
      </div>
    </div>

    <div class="grid grid-cols-3 gap-3">
      <div class="card flex items-center gap-3 p-3.5">
        <span class="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)]"><ImageIcon :size="16" /></span>
        <div>
          <div class="text-[11.5px] text-[var(--muted)]">{{ t('已加载文件') }}</div>
          <div class="mono text-[18px] font-semibold leading-tight">{{ list.length }}</div>
        </div>
      </div>
      <div class="card flex items-center gap-3 p-3.5">
        <span class="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[color-mix(in_srgb,var(--info)_13%,transparent)] text-[var(--info)]"><Upload :size="16" /></span>
        <div>
          <div class="text-[11.5px] text-[var(--muted)]">{{ t('占用空间') }}</div>
          <div class="mono text-[18px] font-semibold leading-tight">{{ formatBytes(totalBytes) }}</div>
        </div>
      </div>
      <div class="card flex items-center gap-3 p-3.5">
        <span class="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[color-mix(in_srgb,var(--ok)_13%,transparent)] text-[var(--ok)]"><FolderGit2 :size="16" /></span>
        <div>
          <div class="text-[11.5px] text-[var(--muted)]">{{ t('被项目引用') }}</div>
          <div class="mono text-[18px] font-semibold leading-tight">{{ refCount }}</div>
        </div>
      </div>
    </div>

    <div class="relative max-w-sm">
      <ImageIcon :size="14" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
      <input v-model="q" class="input !pl-9" :placeholder="t('按文件名或引用项目搜索…')" />
    </div>

    <div v-if="loading" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <div v-for="i in 8" :key="i" class="card overflow-hidden">
        <div class="aspect-[16/10] animate-pulse bg-[var(--surface-2)]" />
        <div class="space-y-2 p-3">
          <div class="h-3 w-2/3 animate-pulse rounded bg-[var(--surface-2)]" />
          <div class="h-3 w-1/3 animate-pulse rounded bg-[var(--surface-2)]" />
        </div>
      </div>
    </div>

    <div v-else-if="filtered.length" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <div v-for="item in filtered" :key="item.key" class="card group overflow-hidden">
        <a :href="item.url" target="_blank" rel="noopener" class="block aspect-[16/10] overflow-hidden bg-[var(--surface-2)]">
          <img :src="item.url" :alt="item.key" loading="lazy" class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        </a>
        <div class="p-3">
          <div class="mono truncate text-[11.5px] text-[var(--text-2)]" :title="item.key">{{ item.key }}</div>
          <div class="mt-1.5 flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span class="mono">{{ formatBytes(item.size) }}</span>
            <span>{{ relativeTime(item.uploaded) }}</span>
          </div>
          <div class="mt-2.5 flex min-h-[22px] flex-wrap gap-1">
            <RouterLink
              v-for="r in item.refs"
              :key="r.id"
              :to="`/admin/projects/${r.id}/edit`"
              class="pill pill-maintaining max-w-full"
              :title="t('被项目「{name}」引用', { name: r.name })"
            >
              <span class="truncate">{{ r.name }}</span>
            </RouterLink>
            <span v-if="!item.refs.length" class="text-[11px] text-[var(--muted)]">{{ t('未被引用') }}</span>
          </div>
          <div class="mt-2.5 flex items-center gap-1.5 border-t border-[var(--border)] pt-2.5">
            <button class="btn btn-sm !flex-1" @click="copy(item)">
              <Check v-if="copiedKey === item.key" :size="12" />
              <Copy v-else :size="12" />
              {{ copiedKey === item.key ? t('已复制') : t('复制链接') }}
            </button>
            <a :href="item.url" target="_blank" rel="noopener" class="btn btn-sm !px-2" :title="t('查看原图')" :aria-label="t('查看原图')"><ExternalLink :size="12" /></a>
            <button class="btn btn-sm btn-danger !px-2" :title="t('删除')" :aria-label="t('删除')" @click="remove(item)"><Trash2 :size="12" /></button>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="card flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span class="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[var(--surface-2)] text-[var(--muted)]"><ImageIcon :size="20" /></span>
      <p class="text-[13px] text-[var(--muted)]">{{ q ? t('没有匹配的图片') : t('媒体库还是空的，上传第一张图片吧') }}</p>
      <button v-if="!q" class="btn btn-sm" @click="fileEl?.click()"><Upload :size="12" /> {{ t('上传图片') }}</button>
    </div>

    <div v-if="cursor && !q" class="flex justify-center">
      <button class="btn" :disabled="loadingMore" @click="load(true)">
        <Loader2 v-if="loadingMore" :size="14" class="animate-spin" />
        {{ loadingMore ? t('加载中…') : t('加载更多') }}
      </button>
    </div>
  </div>
</template>
