<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { History, Rss } from 'lucide-vue-next'
import { api } from '../lib/api'
import { renderMarkdown } from '../lib/markdown'
import { formatDate } from '../lib/format'
import { useSiteStore } from '../stores/site'
import { useI18n } from '../lib/i18n'

const site = useSiteStore()
const { t, lang } = useI18n()
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const list = ref<any[]>([])
const total = ref(0)
const hasMore = ref(false)
const expanded = ref<Set<number>>(new Set())

const PAGE = 20

async function load(offset = 0) {
  if (offset === 0) loading.value = true
  else loadingMore.value = true
  error.value = ''
  try {
    const data = await api<{ list: any[]; total: number; hasMore: boolean }>(
      `/api/public/changelogs?limit=${PAGE}&offset=${offset}`,
    )
    list.value = offset === 0 ? data.list : [...list.value, ...data.list]
    total.value = data.total
    hasMore.value = data.hasMore
  } catch (e: any) {
    error.value = e.message || t('加载失败')
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

onMounted(() => {
  site.load()
  load(0)
})

const years = computed(() => {
  const groups: { year: string; items: any[] }[] = []
  for (const l of list.value) {
    const y = String(l.released_at || '').slice(0, 4) || t('未知')
    let g = groups.find((x) => x.year === y)
    if (!g) {
      g = { year: y, items: [] }
      groups.push(g)
    }
    g.items.push(l)
  }
  return groups
})

function toggle(id: number) {
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
}
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 sm:px-6">
    <section class="border-b border-[var(--border)] pb-8 pt-12 sm:pt-16">
      <div class="mono flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-[var(--muted)]">
        <span class="inline-flex items-center gap-2">
          <span class="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
          {{ site.settings.site_name || 'Dev Portfolio' }} — Changelog
        </span>
        <a href="/rss.xml" target="_blank" class="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--text)]">
          <Rss :size="11" /> RSS
        </a>
      </div>
      <div class="mt-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 class="display text-[36px] sm:text-[48px]">{{ t('更新动态') }}</h1>
          <p class="mt-4 max-w-2xl text-[14px] leading-[1.85] text-[var(--text-2)]">
            {{ t('所有公开项目的版本记录，按时间倒序汇总。点项目名可以回到它的详情页。') }}
          </p>
        </div>
        <p class="mono text-[11px] uppercase tracking-[0.12em] text-[var(--muted)]">
          {{ loading ? t('加载中') : t('共 {n} 条', { n: total }) }}
        </p>
      </div>
    </section>

    <section class="max-w-4xl py-8">
      <!-- 加载态 -->
      <div v-if="loading" class="space-y-8 animate-pulse">
        <div v-for="i in 4" :key="i">
          <div class="h-3 w-28 rounded-sm bg-[var(--surface-2)]" />
          <div class="mt-3 h-4 w-2/3 rounded-sm bg-[var(--surface-2)]" />
          <div class="mt-2 h-3 w-full rounded-sm bg-[var(--surface-2)]" />
        </div>
      </div>

      <!-- 错误态 -->
      <div v-else-if="error" class="border border-dashed border-[var(--border-strong)] px-6 py-14 text-center">
        <p class="text-[14px] font-medium">{{ error }}</p>
        <button class="btn btn-sm mt-4" @click="load(0)">{{ t('重试') }}</button>
      </div>

      <!-- 空态 -->
      <div v-else-if="!list.length" class="flex flex-col items-center gap-3 border border-dashed border-[var(--border-strong)] px-6 py-16 text-center text-[13px] text-[var(--muted)]">
        <History :size="24" class="text-[var(--border-strong)]" />
        <p>{{ t('还没有公开的更新记录。') }}</p>
      </div>

      <template v-else>
        <div v-for="group in years" :key="group.year" class="mb-4">
          <div class="mono sticky top-14 z-10 -mx-2 flex items-center gap-2 bg-[var(--bg)] px-2 py-2 text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">
            <span>{{ group.year }}</span>
            <span class="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
            <span>{{ group.items.length }}</span>
          </div>

          <ol class="divide-y divide-[var(--border)]">
            <li v-for="l in group.items" :key="l.id" class="grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[92px_minmax(0,1fr)]">
              <div class="mono text-[11.5px] leading-6 text-[var(--muted)]">
                <div>{{ formatDate(l.released_at)?.slice(5) }}</div>
                <div v-if="l.version" class="text-[var(--accent)]">{{ l.version }}</div>
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <RouterLink
                    :to="`/project/${l.project_slug}`"
                    class="mono text-[11px] uppercase tracking-[0.1em] text-[var(--muted)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:underline"
                  >
                    {{ l.project_name }}
                  </RouterLink>
                  <h2 class="text-[14.5px] font-semibold tracking-tight">{{ l.title || (l.version ? (lang === 'en' ? `Release ${l.version}` : `发布 ${l.version}`) : t('发布')) }}</h2>
                </div>
                <template v-if="l.content">
                  <div
                    class="prose-hub mt-2 !text-[13px]"
                    :class="expanded.has(l.id) ? '' : 'line-clamp-3'"
                    v-html="renderMarkdown(l.content)"
                  />
                  <button
                    v-if="l.content.length > 120"
                    class="mt-1.5 block w-fit text-[11.5px] font-medium text-[var(--accent)] hover:underline"
                    @click="toggle(l.id)"
                  >
                    {{ expanded.has(l.id) ? t('收起') : t('展开全文') }}
                  </button>
                </template>
              </div>
            </li>
          </ol>
        </div>

        <div v-if="hasMore" class="mt-6 flex justify-center">
          <button class="btn" :disabled="loadingMore" @click="load(list.length)">
            {{ loadingMore ? t('加载中…') : t('加载更早的动态') }}
          </button>
        </div>
      </template>
    </section>
  </div>
</template>
