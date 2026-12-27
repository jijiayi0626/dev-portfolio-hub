<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, ArrowUpRight, ExternalLink, Github, Star, ImageOff, GitFork } from 'lucide-vue-next'
import { api } from '../lib/api'
import { renderMarkdown } from '../lib/markdown'
import { categoryLabel, formatDate, gradientFor, statusLabel, upstreamName } from '../lib/format'
import { useI18n } from '../lib/i18n'

const route = useRoute()
const { t, lang } = useI18n()
const loading = ref(true)
const error = ref('')
const project = ref<any>(null)
const changelogs = ref<any[]>([])
const related = ref<any[]>([])
const activeImage = ref(0)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api<{ project: any; changelogs: any[]; related?: any[] }>(`/api/public/projects/${route.params.slug}`)
    project.value = data.project
    changelogs.value = data.changelogs
    related.value = data.related || []
    activeImage.value = 0
    document.title = data.project.name
  } catch (e: any) {
    error.value = e.message || t('项目不存在')
    project.value = null
    related.value = []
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
const backdrop = computed(() => gradientFor(project.value?.slug || 'x'))
const initial = computed(() => (project.value?.name || '?').charAt(0).toUpperCase())
const relatedNo = computed(() => (changelogs.value.length ? '03' : '02'))
const statusColor = computed(() => {
  switch (project.value?.status) {
    case 'active':
      return 'var(--ok)'
    case 'maintaining':
      return 'var(--accent)'
    case 'experiment':
      return 'var(--warn)'
    default:
      return 'var(--muted)'
  }
})
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
    <RouterLink
      to="/"
      class="mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-[var(--muted)] transition-colors hover:text-[var(--text)]"
    >
      <ArrowLeft :size="13" /> {{ t('返回项目索引') }}
    </RouterLink>

    <!-- 加载态 -->
    <div v-if="loading" class="mt-8 animate-pulse">
      <div class="h-3 w-40 rounded-sm bg-[var(--surface-2)]" />
      <div class="mt-6 h-10 w-2/3 rounded-sm bg-[var(--surface-2)]" />
      <div class="mt-4 h-4 w-1/2 rounded-sm bg-[var(--surface-2)]" />
      <div class="mt-10 aspect-[16/9] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] opacity-50" />
    </div>

    <!-- 错误态 -->
    <div v-else-if="error" class="mt-8 flex flex-col items-center gap-3 border border-dashed border-[var(--border-strong)] px-6 py-20 text-center">
      <ImageOff :size="26" class="text-[var(--border-strong)]" />
      <p class="text-[15px] font-medium">{{ error }}</p>
      <p class="text-[13px] text-[var(--muted)]">{{ t('这个项目可能已下架，或者链接写错了。') }}</p>
      <RouterLink to="/" class="btn mt-2">{{ t('回到首页') }}</RouterLink>
    </div>

    <template v-else-if="project">
      <!-- 头部 -->
      <header class="mt-8 border-b border-[var(--border)] pb-10">
        <div class="mono flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
          <span class="text-[var(--accent)]">{{ t('项目') }}</span>
          <span class="inline-flex items-center gap-1.5">
            <span class="h-1.5 w-1.5 rounded-full" :style="{ background: statusColor }" aria-hidden="true" />
            {{ statusLabel(project.status) }}
          </span>
          <span v-if="project.language">{{ project.language }}</span>
          <span v-if="project.stars" class="inline-flex items-center gap-1">
            <Star :size="11" /> {{ project.stars }} stars
          </span>
          <span v-if="project.pinned" class="text-[var(--accent)]">{{ t('置顶') }}</span>
          <span v-if="project.upstream_repo" class="inline-flex items-center gap-1 text-[var(--text-2)]">
            <GitFork :size="11" /> {{ t('Fork 自') }} {{ upstreamName(project.upstream_repo) }}
          </span>
        </div>

        <h1 class="display mt-5 max-w-4xl text-[36px] sm:text-[52px]">{{ project.name }}</h1>
        <p class="mt-4 max-w-2xl text-[16px] leading-[1.85] text-[var(--text-2)]">{{ project.summary }}</p>

        <div
          v-if="project.upstream_repo"
          class="mt-5 inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[12.5px] text-[var(--text-2)]"
        >
          <GitFork :size="13" class="text-[var(--accent)]" />
          <span>{{ t('本项目 Fork 自') }}</span>
          <a
            :href="project.upstream_repo"
            target="_blank"
            rel="noopener"
            class="mono font-medium text-[var(--text)] underline-offset-4 hover:text-[var(--accent)] hover:underline"
          >{{ upstreamName(project.upstream_repo) }}</a>
          <span class="text-[var(--muted)]">{{ t('，在其基础上二次开发') }}</span>
        </div>

        <div class="mt-7 flex flex-wrap items-center gap-2.5">
          <a
            v-if="project.demo_url"
            :href="project.demo_url"
            target="_blank"
            rel="noopener"
            class="btn btn-primary"
          >
            <ExternalLink :size="14" /> {{ t('在线访问') }}
          </a>
          <a v-if="project.repo_url" :href="project.repo_url" target="_blank" rel="noopener" class="btn">
            <Github :size="14" /> {{ project.upstream_repo ? t('我的 Fork') : t('开源仓库') }}
          </a>
          <a v-if="project.upstream_repo" :href="project.upstream_repo" target="_blank" rel="noopener" class="btn">
            <GitFork :size="14" /> {{ t('上游仓库') }}
          </a>
          <a
            v-if="changelogs.length"
            href="#changelog"
            class="btn btn-ghost text-[var(--muted)] hover:text-[var(--text)]"
          >
            {{ t('查看更新日志') }} <ArrowUpRight :size="13" />
          </a>
        </div>
      </header>

      <div class="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_272px] lg:gap-12">
        <!-- 左栏 -->
        <div class="min-w-0 space-y-12">
          <!-- 图片区 -->
          <figure v-if="gallery.length">
            <div class="overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)]">
              <img :src="gallery[activeImage]" :alt="project.name" class="block aspect-[16/9] h-full w-full object-cover" />
            </div>
            <div v-if="gallery.length > 1" class="mt-3 flex gap-2 overflow-x-auto pb-1">
              <button
                v-for="(img, i) in gallery"
                :key="img + i"
                class="h-14 w-24 shrink-0 overflow-hidden rounded-[8px] border transition-colors"
                :class="i === activeImage ? 'border-[var(--accent)]' : 'border-[var(--border)] hover:border-[var(--border-strong)]'"
                :aria-label="lang === 'en' ? `View image ${i + 1}` : `查看第 ${i + 1} 张图`"
                @click="activeImage = i"
              >
                <img :src="img" alt="" class="h-full w-full object-cover" />
              </button>
            </div>
          </figure>
          <div
            v-else
            class="flex aspect-[16/7] items-end justify-between rounded-[10px] border border-[var(--border)] p-6"
            :style="{ background: backdrop }"
          >
            <span class="mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">{{ t('暂无封面') }}</span>
            <span class="mono text-[64px] font-semibold leading-none text-[var(--text)] opacity-25">{{ initial }}</span>
          </div>

          <!-- 正文 -->
          <section>
            <div class="mb-6 flex items-baseline gap-3 border-b border-[var(--border)] pb-3">
              <span class="mono text-[11px] text-[var(--accent)]">01</span>
              <h2 class="text-[15px] font-semibold tracking-tight">{{ t('项目介绍') }}</h2>
            </div>
            <div class="prose-hub" v-html="bodyHtml" />
            <div v-if="!project.description" class="text-[13px] text-[var(--muted)]">{{ t('作者还没写详细描述。') }}</div>
          </section>

          <!-- 更新日志 -->
          <section v-if="changelogs.length" id="changelog" class="scroll-mt-24">
            <div class="mb-7 flex items-baseline justify-between gap-3 border-b border-[var(--border)] pb-3">
              <div class="flex items-baseline gap-3">
                <span class="mono text-[11px] text-[var(--accent)]">02</span>
                <h2 class="text-[15px] font-semibold tracking-tight">{{ t('更新日志') }}</h2>
              </div>
              <span class="mono text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">{{ changelogs.length }} {{ t('条') }}</span>
            </div>

            <ol class="space-y-9 border-l border-[var(--border)] pl-6">
              <li v-for="log in changelogs" :key="log.id" class="relative">
                <span
                  class="absolute -left-[28px] top-1.5 h-[9px] w-[9px] border-2"
                  style="border-color: var(--accent); background: var(--bg); transform: rotate(45deg)"
                  aria-hidden="true"
                />
                <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span v-if="log.version" class="mono text-[12px] font-medium text-[var(--accent)]">{{ log.version }}</span>
                  <span class="text-[14px] font-medium">{{ log.title }}</span>
                  <span class="mono ml-auto text-[11px] text-[var(--muted)]">{{ formatDate(log.released_at) }}</span>
                </div>
                <div v-if="log.content" class="prose-hub mt-2 !text-[13.5px]" v-html="renderMarkdown(log.content)" />
              </li>
            </ol>
          </section>

          <!-- 相关项目 -->
          <section v-if="related.length">
            <div class="mb-5 flex items-baseline gap-3 border-b border-[var(--border)] pb-3">
              <span class="mono text-[11px] text-[var(--accent)]">{{ relatedNo }}</span>
              <h2 class="text-[15px] font-semibold tracking-tight">{{ t('相关项目') }}</h2>
              <span class="mono ml-auto text-[11px] text-[var(--muted)]">{{ t('同分类或共享技术栈') }}</span>
            </div>
            <div class="grid gap-4 sm:grid-cols-3">
              <RouterLink
                v-for="r in related"
                :key="r.id"
                :to="`/project/${r.slug}`"
                class="card card-hover group overflow-hidden"
              >
                <div class="aspect-[16/9] overflow-hidden border-b border-[var(--border)] bg-[var(--surface-2)]">
                  <img
                    v-if="r.cover_image"
                    :src="r.cover_image"
                    :alt="r.name"
                    loading="lazy"
                    class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div v-else class="flex h-full items-end justify-between p-3" :style="{ background: gradientFor(r.slug) }">
                    <span class="mono text-[10px] uppercase tracking-[0.12em] text-[var(--muted)]">{{ t('暂无封面') }}</span>
                    <span class="mono text-[26px] font-semibold leading-none text-[var(--text)] opacity-25">{{ (r.name || '?').charAt(0).toUpperCase() }}</span>
                  </div>
                </div>
                <div class="p-3">
                  <div class="flex items-center gap-1.5">
                    <span class="truncate text-[13px] font-semibold transition-colors group-hover:text-[var(--accent)]">{{ r.name }}</span>
                    <span v-if="r.upstream_repo" class="tag shrink-0 !px-1.5 !py-0 !text-[9.5px]">Fork</span>
                  </div>
                  <p class="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--muted)]">{{ r.summary }}</p>
                </div>
              </RouterLink>
            </div>
          </section>
        </div>

        <!-- 右栏：细线信息表，不用卡片堆叠 -->
        <aside class="lg:sticky lg:top-20">
          <h3 class="eyebrow border-b border-[var(--border-strong)] pb-2.5">{{ t('项目信息') }}</h3>
          <dl class="text-[13px]">
            <div class="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2.5">
              <dt class="text-[var(--muted)]">{{ t('维护状态') }}</dt>
              <dd class="inline-flex items-center gap-1.5">
                <span class="h-1.5 w-1.5 rounded-full" :style="{ background: statusColor }" aria-hidden="true" />
                {{ statusLabel(project.status) }}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2.5">
              <dt class="text-[var(--muted)]">{{ t('项目来源') }}</dt>
              <dd v-if="project.upstream_repo" class="inline-flex items-center gap-1 text-[var(--accent)]">
                <GitFork :size="11" /> {{ t('Fork 二开') }}
              </dd>
              <dd v-else>{{ t('原创') }}</dd>
            </div>
            <div v-if="categoryLabel(project.category)" class="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2.5">
              <dt class="text-[var(--muted)]">{{ t('分类') }}</dt>
              <dd>{{ categoryLabel(project.category) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2.5">
              <dt class="text-[var(--muted)]">{{ t('最后更新') }}</dt>
              <dd class="mono text-[12px]">{{ formatDate(project.updated_at) }}</dd>
            </div>
            <div v-if="project.language" class="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2.5">
              <dt class="text-[var(--muted)]">{{ t('主要语言') }}</dt>
              <dd>{{ project.language }}</dd>
            </div>
            <div v-if="project.stars" class="flex items-center justify-between gap-3 border-b border-[var(--border)] py-2.5">
              <dt class="text-[var(--muted)]">GitHub Star</dt>
              <dd class="mono inline-flex items-center gap-1 text-[12px]"><Star :size="11" /> {{ project.stars }}</dd>
            </div>
          </dl>

          <div v-if="project.tech_stack?.length" class="mt-7">
            <h3 class="eyebrow border-b border-[var(--border-strong)] pb-2.5">{{ t('技术栈') }}</h3>
            <div class="mt-3 flex flex-wrap gap-1.5">
              <span v-for="t in project.tech_stack" :key="t" class="tag">{{ t }}</span>
            </div>
          </div>

          <div v-if="changelogs.length" class="mt-7">
            <h3 class="eyebrow border-b border-[var(--border-strong)] pb-2.5">{{ t('最近更新') }}</h3>
            <a href="#changelog" class="group mt-3 block">
              <span class="mono text-[11px] text-[var(--accent)]">{{ changelogs[0].version || t('最新') }}</span>
              <span class="mt-1 block text-[13px] leading-relaxed text-[var(--text-2)] transition-colors group-hover:text-[var(--text)]">
                {{ changelogs[0].title }}
              </span>
              <span class="mono mt-1 block text-[11px] text-[var(--muted)]">{{ formatDate(changelogs[0].released_at) }}</span>
            </a>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>
