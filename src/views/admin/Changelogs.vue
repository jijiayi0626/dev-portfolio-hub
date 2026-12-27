<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { History, Plus, Trash2, Rss, RefreshCw, Loader2, ExternalLink } from 'lucide-vue-next'
import { api } from '../../lib/api'
import { formatDate, relativeTime } from '../../lib/format'
import { renderMarkdown } from '../../lib/markdown'
import { toast, toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

const { t } = useI18n()

const projects = ref<any[]>([])
const logs = ref<any[]>([])
const total = ref(0)
const loading = ref(true)
const saving = ref(false)
const filterProject = ref('')
const expanded = ref<Set<number>>(new Set())

function toggleExpand(id: number) {
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
}

const form = ref({
  projectId: '',
  version: '',
  title: '',
  content: '',
  released_at: new Date().toISOString().slice(0, 10),
})

async function loadProjects() {
  try {
    const d = await api<{ list: any[] }>('/api/admin/projects')
    projects.value = d.list
    if (!form.value.projectId && d.list.length) form.value.projectId = String(d.list[0].id)
  } catch (e) {
    toastError(e, t('读取项目失败'))
  }
}

async function loadLogs() {
  loading.value = true
  try {
    const d = await api<{ list: any[]; total: number }>(
      `/api/admin/changelogs?limit=200${filterProject.value ? `&project_id=${filterProject.value}` : ''}`,
    )
    logs.value = d.list
    total.value = d.total
  } catch (e) {
    toastError(e, t('读取更新日志失败'))
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await loadProjects()
  await loadLogs()
})

watch(filterProject, loadLogs)

const selectedProject = computed(() => projects.value.find((p) => String(p.id) === form.value.projectId))

async function submit() {
  if (!form.value.projectId) return toast(t('请选择项目'), 'error')
  if (!form.value.version.trim() && !form.value.title.trim()) return toast(t('版本号或标题至少填一个'), 'error')
  saving.value = true
  try {
    await api(`/api/admin/projects/${form.value.projectId}/changelogs`, {
      method: 'POST',
      body: JSON.stringify({
        version: form.value.version,
        title: form.value.title,
        content: form.value.content,
        released_at: form.value.released_at,
      }),
    })
    toast(t('更新日志已添加'), 'success')
    form.value.version = ''
    form.value.title = ''
    form.value.content = ''
    await loadLogs()
  } catch (e) {
    toastError(e, t('添加失败'))
  } finally {
    saving.value = false
  }
}

async function remove(log: any) {
  if (!confirm(t('确定删除「{name}」的这条更新日志吗？', { name: log.project_name }))) return
  try {
    await api(`/api/admin/changelogs/${log.id}`, { method: 'DELETE' })
    toast(t('已删除'), 'success')
    await loadLogs()
  } catch (e) {
    toastError(e)
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-[22px] font-semibold tracking-tight">{{ t('更新日志') }}</h1>
        <p class="mt-1 text-[13px] text-[var(--muted)]">{{ t('跨项目查看与维护所有版本的更新记录，公开项目的日志会进入 RSS') }}</p>
      </div>
      <div class="flex gap-2">
        <a href="/rss.xml" target="_blank" rel="noopener" class="btn"><Rss :size="14" /> {{ t('RSS 订阅') }}</a>
        <button class="btn" :disabled="loading" @click="loadLogs()"><RefreshCw :size="14" :class="{ 'animate-spin': loading }" /> {{ t('刷新') }}</button>
      </div>
    </div>

    <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <!-- 时间线 -->
      <div class="card overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
          <div class="flex items-center gap-2">
            <History :size="14" class="text-[var(--muted)]" />
            <h2 class="text-[13px] font-semibold">{{ t('全部记录') }}</h2>
            <span class="mono text-[11px] text-[var(--muted)]">{{ t('{n} 条', { n: total }) }}</span>
          </div>
          <select v-model="filterProject" class="select !h-[32px] !w-[190px] !py-1 !text-[12px]">
            <option value="">{{ t('全部项目') }}</option>
            <option v-for="p in projects" :key="p.id" :value="String(p.id)">{{ p.name }}</option>
          </select>
        </div>

        <div v-if="loading" class="py-14 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>
        <ul v-else-if="logs.length" class="divide-y divide-[var(--border)]">
          <li v-for="l in logs" :key="l.id" class="flex items-start gap-4 px-4 py-4 transition-colors hover:bg-[color-mix(in_srgb,var(--surface-2)_55%,transparent)]">
            <div class="mono w-[76px] shrink-0 pt-0.5 text-[11px] leading-relaxed text-[var(--muted)]">
              <div>{{ formatDate(l.released_at) }}</div>
              <div class="mt-0.5 opacity-70">{{ relativeTime(l.created_at) }}</div>
            </div>
            <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span v-if="l.version" class="tag !text-[var(--accent)]">{{ l.version }}</span>
                <span class="text-[13.5px] font-medium">{{ l.title || t('更新') }}</span>
              </div>
              <template v-if="l.content">
                <div v-if="expanded.has(l.id)" class="prose-hub mt-2 !text-[12.5px] !leading-[1.75]" v-html="renderMarkdown(l.content)" />
                <p v-else class="mt-1.5 line-clamp-3 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--text-2)]">{{ l.content }}</p>
                <button
                  v-if="l.content.length > 80"
                  class="mt-1.5 block w-fit text-[11.5px] font-medium text-[var(--accent)] hover:underline"
                  @click="toggleExpand(l.id)"
                >
                  {{ expanded.has(l.id) ? t('收起') : t('展开全文') }}
                </button>
              </template>
              <RouterLink :to="`/admin/projects/${l.project_id}/edit`" class="mt-2 inline-flex items-center gap-1 text-[11.5px] text-[var(--muted)] hover:text-[var(--accent)]">
                {{ l.project_name }}
                <span class="pill !px-1.5 !py-0 !text-[10px]">{{ l.project_visibility === 'public' ? t('公开') : t('私有') }}</span>
                <ExternalLink :size="10" />
              </RouterLink>
            </div>
            <button class="btn btn-sm btn-danger shrink-0 !border-transparent !px-2" :title="t('删除这条日志')" @click="remove(l)">
              <Trash2 :size="12" />
            </button>
          </li>
        </ul>
        <div v-else class="flex flex-col items-center gap-2 px-6 py-14 text-center text-[13px] text-[var(--muted)]">
          <History :size="22" class="opacity-40" />
          <span>{{ filterProject ? t('这个项目还没有更新日志') : t('还没有更新日志，在右侧添加第一条吧') }}</span>
        </div>
      </div>

      <!-- 新增 -->
      <div class="card p-5 xl:sticky xl:top-[76px]">
        <div class="mb-4 flex items-center gap-2">
          <Plus :size="15" class="text-[var(--accent)]" />
          <h2 class="text-[13px] font-semibold">{{ t('新增更新日志') }}</h2>
        </div>
        <div class="field">
          <label class="label">{{ t('所属项目') }}</label>
          <select v-model="form.projectId" class="select">
            <option v-for="p in projects" :key="p.id" :value="String(p.id)">{{ p.name }}</option>
          </select>
          <p v-if="selectedProject" class="mt-1.5 text-[11px] text-[var(--muted)]">
            {{ t('公开项目会同步出现在前台详情页与 RSS 中') }}
          </p>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="field">
            <label class="label">{{ t('版本号') }}</label>
            <input v-model="form.version" class="input mono" placeholder="v1.0.0" />
          </div>
          <div class="field">
            <label class="label">{{ t('发布日期') }}</label>
            <input v-model="form.released_at" type="date" class="input" />
          </div>
        </div>
        <div class="field">
          <label class="label">{{ t('标题') }}</label>
          <input v-model="form.title" class="input" :placeholder="t('一句话概括这次更新')" />
        </div>
        <div class="field">
          <label class="label">{{ t('详细内容') }}</label>
          <textarea v-model="form.content" class="textarea" :placeholder="t('新增了什么、修复了什么…')" />
        </div>
        <button class="btn btn-primary w-full" :disabled="saving" @click="submit">
          <Loader2 v-if="saving" :size="14" class="animate-spin" />
          <Plus v-else :size="14" />
          {{ saving ? t('保存中…') : t('添加日志') }}
        </button>
      </div>
    </div>
  </div>
</template>
