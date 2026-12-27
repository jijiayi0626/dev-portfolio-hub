<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Save,
  Upload,
  X,
  Sparkles,
  Trash2,
  Plus,
  Eye,
  Image as ImageIcon,
  History,
  RefreshCw,
} from 'lucide-vue-next'
import { api, uploadImage } from '../../lib/api'
import { renderMarkdown } from '../../lib/markdown'
import { CATEGORY_OPTIONS, STATUS_OPTIONS, formatDate } from '../../lib/format'
import { toast, toastError } from '../../lib/toast'
import { useI18n } from '../../lib/i18n'

const { t } = useI18n()

const route = useRoute()
const router = useRouter()

const isNew = computed(() => !route.params.id)
const id = computed(() => Number(route.params.id || 0))

const loading = ref(!isNew.value)
const saving = ref(false)
const uploadingCover = ref(false)
const uploadingGallery = ref(false)
const aiBusy = ref(false)
const previewMode = ref(false)

const form = ref({
  name: '',
  slug: '',
  summary: '',
  description: '',
  cover_image: '',
  gallery: [] as string[],
  demo_url: '',
  repo_url: '',
  techInput: '',
  status: 'active',
  visibility: 'public',
  category: '',
  upstream_repo: '',
  pinned: false,
  sort_order: 0,
  stars: 0,
  language: '',
})

const changelogs = ref<any[]>([])
const newLog = ref({ version: '', title: '', content: '', released_at: new Date().toISOString().slice(0, 10) })

async function load() {
  if (isNew.value) return
  loading.value = true
  try {
    const data = await api<{ project: any; changelogs: any[] }>(`/api/admin/projects/${id.value}`)
    const p = data.project
    form.value = {
      name: p.name,
      slug: p.slug,
      summary: p.summary || '',
      description: p.description || '',
      cover_image: p.cover_image || '',
      gallery: p.gallery || [],
      demo_url: p.demo_url || '',
      repo_url: p.repo_url || '',
      techInput: (p.tech_stack || []).join(', '),
      status: p.status,
      visibility: p.visibility,
      category: p.category || '',
      upstream_repo: p.upstream_repo || '',
      pinned: !!p.pinned,
      sort_order: p.sort_order || 0,
      stars: p.stars || 0,
      language: p.language || '',
    }
    changelogs.value = data.changelogs
  } catch (e) {
    toastError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

function payload() {
  return {
    name: form.value.name,
    slug: form.value.slug,
    summary: form.value.summary,
    description: form.value.description,
    cover_image: form.value.cover_image,
    gallery: form.value.gallery,
    demo_url: form.value.demo_url,
    repo_url: form.value.repo_url,
    tech_stack: form.value.techInput,
    status: form.value.status,
    visibility: form.value.visibility,
    category: form.value.category,
    upstream_repo: form.value.upstream_repo,
    pinned: form.value.pinned,
    sort_order: form.value.sort_order,
    stars: form.value.stars,
    language: form.value.language,
  }
}

async function save() {
  if (!form.value.name.trim()) return toast(t('请填写项目名称'), 'error')
  saving.value = true
  try {
    if (isNew.value) {
      const data = await api<{ project: any }>('/api/admin/projects', { method: 'POST', body: JSON.stringify(payload()) })
      toast(t('项目已创建'), 'success')
      await router.replace(`/admin/projects/${data.project.id}/edit`)
      await load()
    } else {
      await api(`/api/admin/projects/${id.value}`, { method: 'PUT', body: JSON.stringify(payload()) })
      toast(t('已保存'), 'success')
      await load()
    }
  } catch (e) {
    toastError(e, t('保存失败'))
  } finally {
    saving.value = false
  }
}

async function onCoverChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  uploadingCover.value = true
  try {
    const res = await uploadImage(file)
    form.value.cover_image = res.url
    toast(t('封面已上传'), 'success')
  } catch (err) {
    toastError(err, t('上传失败'))
  } finally {
    uploadingCover.value = false
    input.value = ''
  }
}

async function onGalleryChange(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files || [])
  if (!files.length) return
  uploadingGallery.value = true
  try {
    for (const f of files) {
      const res = await uploadImage(f)
      form.value.gallery.push(res.url)
    }
    toast(t('图片已上传'), 'success')
  } catch (err) {
    toastError(err, t('上传失败'))
  } finally {
    uploadingGallery.value = false
    input.value = ''
  }
}

function removeGallery(i: number) {
  form.value.gallery.splice(i, 1)
}

async function aiSummary() {
  const content = form.value.description || form.value.summary
  if (!content.trim()) return toast(t('先写点项目描述，AI 才有素材'), 'error')
  aiBusy.value = true
  try {
    const res = await api<{ text: string; model?: string; fallback?: boolean }>('/api/admin/ai/generate', {
      method: 'POST',
      body: JSON.stringify({ task: 'summary', name: form.value.name, content }),
    })
    form.value.summary = res.text.trim()
    toast(res.fallback && res.model ? t('已生成简介（主模型限流，自动切换 {model}），记得保存', { model: res.model }) : t('已生成简介，记得保存'), 'success')
  } catch (e) {
    toastError(e, t('生成失败'))
  } finally {
    aiBusy.value = false
  }
}

const syncingReleases = ref(false)
async function syncReleases() {
  if (isNew.value) return
  syncingReleases.value = true
  try {
    const res = await api<{ inserted: number; skipped: number; failed: number }>('/api/admin/github/sync-releases', {
      method: 'POST',
      body: JSON.stringify({ project_id: id.value }),
    })
    toast(
      res.inserted ? t('已从 GitHub 同步 {n} 条更新日志', { n: res.inserted }) + (res.skipped ? t('，跳过 {n} 条已有记录', { n: res.skipped }) : '') : t('没有新 Release（已有 {n} 条）', { n: res.skipped }),
      res.inserted ? 'success' : 'info',
    )
    await load()
  } catch (e) {
    toastError(e, t('同步失败'))
  } finally {
    syncingReleases.value = false
  }
}

async function addChangelog() {
  if (!newLog.value.version.trim() && !newLog.value.title.trim()) return toast(t('版本号或标题至少填一个'), 'error')
  try {
    await api(`/api/admin/projects/${id.value}/changelogs`, { method: 'POST', body: JSON.stringify(newLog.value) })
    newLog.value = { version: '', title: '', content: '', released_at: new Date().toISOString().slice(0, 10) }
    toast(t('已添加更新日志'), 'success')
    await load()
  } catch (e) {
    toastError(e)
  }
}

async function removeChangelog(log: any) {
  if (!confirm(t('删除更新日志「{name}」？', { name: log.title || log.version }))) return
  try {
    await api(`/api/admin/changelogs/${log.id}`, { method: 'DELETE' })
    toast(t('已删除'), 'success')
    await load()
  } catch (e) {
    toastError(e)
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <RouterLink to="/admin/projects" class="btn btn-ghost btn-sm !border-transparent"><ArrowLeft :size="15" /></RouterLink>
        <div>
          <h1 class="text-[20px] font-semibold tracking-tight">{{ isNew ? t('新建项目') : t('编辑项目') }}</h1>
          <p v-if="!isNew" class="mono mt-0.5 text-[12px] text-[var(--muted)]">/{{ form.slug }}</p>
        </div>
      </div>
      <div class="flex gap-2">
        <RouterLink v-if="!isNew && form.visibility === 'public'" :to="`/project/${form.slug}`" target="_blank" class="btn"><Eye :size="14" /> {{ t('前台查看') }}</RouterLink>
        <button class="btn btn-primary" :disabled="saving" @click="save">
          <Save :size="14" /> {{ saving ? t('保存中…') : t('保存') }}
        </button>
      </div>
    </div>

    <div v-if="loading" class="card p-10 text-center text-[13px] text-[var(--muted)]">{{ t('加载中…') }}</div>

    <div v-else class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <!-- 主表单 -->
      <div class="min-w-0 space-y-5">
        <div class="card p-5">
          <h2 class="mb-4 text-[13px] font-semibold">{{ t('基础信息') }}</h2>
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="label">{{ t('项目名称 *') }}</label>
              <input v-model="form.name" class="input" :placeholder="t('例如：INU Space')" />
            </div>
            <div>
              <label class="label">{{ t('访问路径（slug）') }}</label>
              <input v-model="form.slug" class="input mono" :placeholder="t('留空则按名称自动生成')" />
            </div>
          </div>

          <div class="mt-4">
            <div class="mb-1.5 flex items-center justify-between">
              <label class="label !mb-0">{{ t('一句话简介') }}</label>
              <button class="btn btn-ghost btn-sm !border-transparent !text-[var(--accent)]" :disabled="aiBusy" @click="aiSummary">
                <Sparkles :size="12" /> {{ aiBusy ? t('生成中…') : t('AI 生成') }}
              </button>
            </div>
            <textarea v-model="form.summary" class="textarea !min-h-[70px]" :placeholder="t('一两句话说清楚它是做什么的')" />
          </div>
        </div>

        <div class="card p-5">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-[13px] font-semibold">{{ t('详细介绍（Markdown）') }}</h2>
            <div class="flex rounded-[8px] border border-[var(--border)] p-0.5">
              <button class="btn btn-sm !border-transparent" :class="{ '!bg-[var(--surface-2)]': !previewMode }" @click="previewMode = false">{{ t('编辑') }}</button>
              <button class="btn btn-sm !border-transparent" :class="{ '!bg-[var(--surface-2)]': previewMode }" @click="previewMode = true">{{ t('预览') }}</button>
            </div>
          </div>
          <textarea
            v-if="!previewMode"
            v-model="form.description"
            class="textarea mono !min-h-[320px] !text-[13px]"
            :placeholder="t('## 项目简介\n\n支持标题、列表、代码块、链接……')"
          />
          <div v-else class="min-h-[320px] rounded-[8px] border border-[var(--border)] p-5">
            <div class="prose-hub" v-html="renderMarkdown(form.description)" />
            <p v-if="!form.description" class="text-[13px] text-[var(--muted)]">{{ t('还没有内容') }}</p>
          </div>
        </div>

        <!-- 图片 -->
        <div class="card p-5">
          <h2 class="mb-4 text-[13px] font-semibold">{{ t('封面与截图') }}</h2>

          <label class="label">{{ t('封面图') }}</label>
          <div class="relative flex aspect-[16/7] items-center justify-center overflow-hidden rounded-[8px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)]">
            <img v-if="form.cover_image" :src="form.cover_image" class="h-full w-full object-cover" />
            <div v-else class="flex flex-col items-center gap-2 text-[12px] text-[var(--muted)]">
              <ImageIcon :size="22" />
              {{ t('还没有封面') }}
            </div>
            <div class="absolute right-2 top-2 flex gap-1.5">
              <label class="btn btn-sm cursor-pointer">
                <Upload :size="12" /> {{ uploadingCover ? t('上传中…') : t('上传封面') }}
                <input type="file" accept="image/*" class="hidden" :disabled="uploadingCover" @change="onCoverChange" />
              </label>
              <button v-if="form.cover_image" class="btn btn-sm btn-danger" @click="form.cover_image = ''"><X :size="12" /></button>
            </div>
          </div>

          <div class="mt-5 flex items-center justify-between">
            <label class="label !mb-0">{{ t('截图画廊') }}</label>
            <label class="btn btn-sm cursor-pointer">
              <Plus :size="12" /> {{ uploadingGallery ? t('上传中…') : t('添加图片') }}
              <input type="file" accept="image/*" multiple class="hidden" :disabled="uploadingGallery" @change="onGalleryChange" />
            </label>
          </div>
          <div v-if="form.gallery.length" class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div v-for="(img, i) in form.gallery" :key="img + i" class="group relative aspect-[4/3] overflow-hidden rounded-[8px] border border-[var(--border)]">
              <img :src="img" class="h-full w-full object-cover" />
              <button class="absolute right-1.5 top-1.5 rounded-[8px] bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100" @click="removeGallery(i)">
                <X :size="12" />
              </button>
            </div>
          </div>
          <p v-else class="mt-2 text-[12px] text-[var(--muted)]">{{ t('上传后会自动压缩请在浏览器端完成；单张不超过 5MB。') }}</p>
        </div>

        <!-- 更新日志 -->
        <div v-if="!isNew" class="card p-5">
          <div class="mb-4 flex items-center justify-between gap-2">
            <h2 class="flex items-center gap-1.5 text-[13px] font-semibold"><History :size="14" class="text-[var(--accent)]" /> {{ t('更新日志') }}</h2>
            <button
              v-if="form.repo_url.includes('github.com')"
              class="btn btn-sm"
              :disabled="syncingReleases"
              :title="t('读取仓库的 GitHub Releases 并写成更新日志，已存在的版本号会自动跳过')"
              @click="syncReleases"
            >
              <RefreshCw :size="12" :class="{ 'animate-spin': syncingReleases }" />
              {{ syncingReleases ? t('同步中…') : t('从 GitHub 同步 Release') }}
            </button>
          </div>
          <div class="mb-4 grid gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] p-3.5 sm:grid-cols-3">
            <div>
              <label class="label">{{ t('版本号') }}</label>
              <input v-model="newLog.version" class="input mono" placeholder="v1.0.0" />
            </div>
            <div>
              <label class="label">{{ t('标题') }}</label>
              <input v-model="newLog.title" class="input" :placeholder="t('这次更新了什么')" />
            </div>
            <div>
              <label class="label">{{ t('发布日期') }}</label>
              <input v-model="newLog.released_at" type="date" class="input" />
            </div>
            <div class="sm:col-span-3">
              <label class="label">{{ t('详情（Markdown）') }}</label>
              <textarea v-model="newLog.content" class="textarea !min-h-[70px]" :placeholder="t('支持 Markdown 列表')" />
            </div>
            <div class="sm:col-span-3">
              <button class="btn btn-primary btn-sm" @click="addChangelog"><Plus :size="12" /> {{ t('添加记录') }}</button>
            </div>
          </div>

          <ul class="space-y-2.5">
            <li v-for="log in changelogs" :key="log.id" class="flex items-start justify-between gap-3 rounded-[8px] border border-[var(--border)] px-3.5 py-3">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span v-if="log.version" class="mono rounded-[8px] border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] text-[var(--accent)]">{{ log.version }}</span>
                  <span class="text-[13px] font-medium">{{ log.title }}</span>
                  <span class="text-[11px] text-[var(--muted)]">{{ formatDate(log.released_at) }}</span>
                </div>
                <p v-if="log.content" class="mt-1.5 whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--muted)]">{{ log.content }}</p>
              </div>
              <button class="btn btn-sm btn-danger shrink-0" @click="removeChangelog(log)"><Trash2 :size="12" /></button>
            </li>
            <li v-if="!changelogs.length" class="py-6 text-center text-[12px] text-[var(--muted)]">{{ t('还没有更新日志') }}</li>
          </ul>
        </div>
      </div>

      <!-- 侧栏 -->
      <div class="space-y-5 xl:sticky xl:top-20">
        <div class="card p-5">
          <h2 class="mb-4 text-[13px] font-semibold">{{ t('发布设置') }}</h2>
          <div class="field">
            <label class="label">{{ t('可见性') }}</label>
            <select v-model="form.visibility" class="select">
              <option value="public">{{ t('公开 — 前台可见') }}</option>
              <option value="private">{{ t('私有 — 仅后台可见') }}</option>
            </select>
          </div>
          <div class="field">
            <label class="label">{{ t('维护状态') }}</label>
            <select v-model="form.status" class="select">
              <option v-for="s in STATUS_OPTIONS" :key="s.value" :value="s.value">{{ t(s.label) }}</option>
            </select>
          </div>
          <div class="field">
            <label class="label">{{ t('项目分类') }}</label>
            <select v-model="form.category" class="select">
              <option value="">{{ t('未分类') }}</option>
              <option v-for="c in CATEGORY_OPTIONS" :key="c.value" :value="c.value">{{ t(c.label) }}</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div class="field">
              <label class="label">{{ t('排序权重') }}</label>
              <input v-model.number="form.sort_order" type="number" class="input" />
            </div>
            <div class="field">
              <label class="label">{{ t('Star 数') }}</label>
              <input v-model.number="form.stars" type="number" class="input" />
            </div>
          </div>
          <label class="flex cursor-pointer items-center justify-between rounded-[8px] border border-[var(--border)] px-3 py-2.5 text-[13px]">
            <span>{{ t('置顶到前台首页') }}</span>
            <input v-model="form.pinned" type="checkbox" class="h-4 w-4 accent-[var(--accent)]" />
          </label>
        </div>

        <div class="card p-5">
          <h2 class="mb-4 text-[13px] font-semibold">{{ t('链接与技术栈') }}</h2>
          <div class="field">
            <label class="label">{{ t('在线预览地址') }}</label>
            <input v-model="form.demo_url" class="input" placeholder="https://…" />
          </div>
          <div class="field">
            <label class="label">{{ t('开源仓库地址') }}</label>
            <input v-model="form.repo_url" class="input" placeholder="https://github.com/…" />
          </div>
          <div class="field">
            <label class="label">{{ t('Fork 上游仓库（选填）') }}</label>
            <input v-model="form.upstream_repo" class="input mono" placeholder="https://github.com/owner/repo" />
            <p class="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
              {{ t('留空表示原创项目；填写后前台会标注「Fork 二开」并链接到上游仓库。') }}
            </p>
          </div>
          <div class="field">
            <label class="label">{{ t('主语言') }}</label>
            <input v-model="form.language" class="input" placeholder="TypeScript" />
          </div>
          <div class="field !mb-0">
            <label class="label">{{ t('技术栈（英文逗号分隔）') }}</label>
            <input v-model="form.techInput" class="input" placeholder="Vue 3, Hono, D1" />
            <p class="mt-1.5 text-[11px] text-[var(--muted)]">{{ t('前台会自动切成标签展示') }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
