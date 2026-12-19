<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, ExternalLink, Github, Star, Clock, Layers, History, ImageOff } from 'lucide-vue-next'
import { api } from '../lib/api'
import { renderMarkdown } from '../lib/markdown'
import { formatDate, gradientFor, statusLabel } from '../lib/format'

const route = useRoute()
const loading = ref(true)
const error = ref('')
const project = ref<any>(null)
const changelogs = ref<any[]>([])
const activeImage = ref(0)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api<{ project: any; changelogs: any[] }>(`/api/public/projects/${route.params.slug}`)
    project.value = data.project
    changelogs.value = data.changelogs
    activeImage.value = 0
    document.title = data.project.name
  } catch (e: any) {
    error.value = e.message || '项目不存在'
    project.value = null
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => route.params.slug, load)

const gallery = computed<string[]>(() => {
  if (!project.value) return []
  const list: string[] = []
  if (project.value.cover_image) list.push(project.value.cover_image)
  for (const g of project.value.gallery || []) if (g && !list.includes(g)) list.push(g)
  return list
})

const bodyHtml = computed(() => renderMarkdown(project.value?.description || ''))
const gradient = computed(() => gradientFor(project.value?.slug || 'x'))
const initial = computed(() => (project.value?.name || '?').charAt(0).toUpperCase())
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
    <RouterLink to="/" class="inline-flex items-center gap-1.5 text-[13px] text-[var(--muted)] transition hover:text-[var(--text)]">
      <ArrowLeft :size="14" /> 返回项目列表
    </RouterLink>

    <div v-if="loading" class="mt-8 grid gap-6 lg:grid-cols-[1fr_300px]">
      <div class="card h-[420px] animate-pulse !bg-[var(--surface-2)] opacity-60" />
      <div class="card h-[280px] animate-pulse !bg-[var(--surface-2)] opacity-60" />
    </div>

    <div v-else-if="error" class="card mt-8 flex flex-col items-center gap-3 px-6 py-20 text-center">
      <ImageOff :size="28" class="text-[var(--border-strong)]" />
      <p class="text-[15px] font-medium">{{ error }}</p>
      <p class="text-[13px] text-[var(--muted)]">这个项目可能已下架，或者链接写错了。</p>
      <RouterLink to="/" class="btn mt-2">回到首页</RouterLink>
    </div>

    <template v-else-if="project">
      <!-- 头部 -->
      <header class="mt-6 flex flex-col gap-5">
        <div class="flex flex-wrap items-center gap-2">
          <span class="pill" :class="`pill-${project.status}`"><span class="pill-dot" />{{ statusLabel(project.status) }}</span>
          <span v-if="project.language" class="tag">{{ project.language }}</span>
          <span v-if="project.stars" class="tag"><Star :size="11" /> {{ project.stars }}</span>
        </div>
        <div>
          <h1 class="text-[30px] font-semibold leading-tight tracking-tight sm:text-[38px]">{{ project.name }}</h1>
          <p class="mt-3 max-w-3xl text-[15px] leading-relaxed text-[var(--text-2)]">{{ project.summary }}</p>
        </div>
        <div class="flex flex-wrap gap-2.5">
          <a v-if="project.demo_url" :href="project.demo_url" target="_blank" rel="noopener" class="btn btn-primary">
            <ExternalLink :size="14" /> 在线预览
          </a>
          <a v-if="project.repo_url" :href="project.repo_url" target="_blank" rel="noopener" class="btn">
            <Github :size="14" /> 开源仓库
          </a>
        </div>
      </header>

      <div class="mt-9 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <!-- 左栏 -->
        <div class="min-w-0 space-y-6">
          <!-- 图片区 -->
          <div v-if="gallery.length" class="card overflow-hidden">
            <div class="relative aspect-[16/9] overflow-hidden bg-[var(--surface-2)]">
              <img :src="gallery[activeImage]" :alt="project.name" class="h-full w-full object-cover" />
            </div>
            <div v-if="gallery.length > 1" class="flex gap-2 overflow-x-auto border-t border-[var(--border)] p-2.5">
              <button
                v-for="(img, i) in gallery"
                :key="img + i"
                class="h-14 w-24 shrink-0 overflow-hidden rounded-lg border transition"
                :style="{ borderColor: i === activeImage ? 'var(--accent)' : 'var(--border)' }"
                @click="activeImage = i"
              >
                <img :src="img" class="h-full w-full object-cover" />
              </button>
            </div>
          </div>
          <div v-else class="card flex aspect-[16/7] items-center justify-center overflow-hidden" :style="{ background: gradient }">
            <span class="mono text-6xl font-bold text-white/80">{{ initial }}</span>
          </div>

          <!-- 正文 -->
          <article class="card p-6 sm:p-7">
            <h2 class="mb-4 flex items-center gap-2 text-[15px] font-semibold"><Layers :size="15" class="text-[var(--accent)]" /> 项目介绍</h2>
            <div class="prose-hub" v-html="bodyHtml" />
            <div v-if="!project.description" class="text-[13px] text-[var(--muted)]">作者还没写详细描述。</div>
          </article>

          <!-- 更新日志 -->
          <article v-if="changelogs.length" id="changelog" class="card p-6 sm:p-7">
            <h2 class="mb-5 flex items-center gap-2 text-[15px] font-semibold"><History :size="15" class="text-[var(--accent)]" /> 更新日志</h2>
            <ol class="relative ml-1.5 space-y-6 border-l border-[var(--border)] pl-5">
              <li v-for="log in changelogs" :key="log.id" class="relative">
                <span class="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full border-2" style="border-color: var(--accent); background: var(--bg)" />
                <div class="flex flex-wrap items-center gap-2">
                  <span v-if="log.version" class="mono rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] text-[var(--accent)]">{{ log.version }}</span>
                  <span class="text-[14px] font-medium">{{ log.title }}</span>
                  <span class="text-[12px] text-[var(--muted)]">{{ formatDate(log.released_at) }}</span>
                </div>
                <div v-if="log.content" class="prose-hub mt-2 !text-[13.5px]" v-html="renderMarkdown(log.content)" />
              </li>
            </ol>
          </article>
        </div>

        <!-- 右栏 -->
        <aside class="space-y-4 lg:sticky lg:top-20">
          <div class="card p-5">
            <h3 class="mb-4 text-[13px] font-semibold text-[var(--muted)]">项目信息</h3>
            <dl class="space-y-3 text-[13px]">
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--muted)]">维护状态</dt>
                <dd><span class="pill" :class="`pill-${project.status}`"><span class="pill-dot" />{{ statusLabel(project.status) }}</span></dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="text-[var(--muted)]">最后更新</dt>
                <dd class="mono text-[12px]">{{ formatDate(project.updated_at) }}</dd>
              </div>
              <div v-if="project.language" class="flex items-center justify-between gap-3">
                <dt class="text-[var(--muted)]">主要语言</dt>
                <dd>{{ project.language }}</dd>
              </div>
              <div v-if="project.stars" class="flex items-center justify-between gap-3">
                <dt class="text-[var(--muted)]">GitHub Star</dt>
                <dd class="inline-flex items-center gap-1"><Star :size="12" /> {{ project.stars }}</dd>
              </div>
            </dl>
            <div v-if="project.tech_stack?.length" class="mt-5 border-t border-[var(--border)] pt-4">
              <h3 class="mb-2.5 text-[13px] font-semibold text-[var(--muted)]">技术栈</h3>
              <div class="flex flex-wrap gap-1.5">
                <span v-for="t in project.tech_stack" :key="t" class="tag">{{ t }}</span>
              </div>
            </div>
          </div>

          <div v-if="changelogs.length" class="card p-5">
            <h3 class="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-[var(--muted)]"><Clock :size="13" /> 最近更新</h3>
            <a href="#changelog" class="block rounded-lg px-2 py-1.5 text-[13px] transition hover:bg-[var(--surface-2)]">
              <span class="mono text-[11px] text-[var(--accent)]">{{ changelogs[0].version || '最新' }}</span>
              <span class="ml-2">{{ changelogs[0].title }}</span>
            </a>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>
