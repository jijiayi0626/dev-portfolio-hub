<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, GitFork, Star } from 'lucide-vue-next'
import { categoryLabel, gradientFor, isForkProject, relativeTime, statusLabel, upstreamName } from '../lib/format'
import { useI18n } from '../lib/i18n'

const props = defineProps<{ project: any; index?: number }>()
const { t } = useI18n()

const cover = computed(() => props.project.cover_image || '')
const backdrop = computed(() => gradientFor(props.project.slug || props.project.name))
const initial = computed(() => (props.project.name || '?').trim().charAt(0).toUpperCase())
const tags = computed(() => (props.project.tech_stack || []).slice(0, 3))
const moreTags = computed(() => Math.max(0, (props.project.tech_stack || []).length - 3))
const num = computed(() => String((props.index ?? 0) + 1).padStart(2, '0'))
const statusColor = computed(() => {
  switch (props.project.status) {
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
  <RouterLink
    :to="`/project/${project.slug}`"
    class="group flex flex-col"
    :style="{ '--i': Math.min(index ?? 0, 10) }"
  >
    <!-- 封面：直角 + 细线，不用发光阴影 -->
    <div class="relative aspect-[16/10] overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] transition-colors duration-200 group-hover:border-[var(--border-strong)]">
      <img
        v-if="cover"
        :src="cover"
        :alt="project.name"
        loading="lazy"
        class="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.025]"
      />
      <div
        v-else
        class="relative flex h-full w-full items-end justify-between p-4"
        :style="{ background: backdrop }"
      >
        <span class="mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">No cover</span>
        <span class="mono text-[44px] font-semibold leading-none text-[var(--text)] opacity-25">{{ initial }}</span>
      </div>

      <span
        v-if="project.pinned"
        class="absolute left-0 top-0 rounded-br-[8px] bg-[var(--accent)] px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--accent-ink)]"
      >
        {{ t('置顶') }}
      </span>

      <span class="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-[6px] border border-white/15 bg-black/45 text-white opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
        <ArrowUpRight :size="14" />
      </span>
    </div>

    <!-- 文字区 -->
    <div class="flex flex-1 flex-col pt-3.5">
      <div class="flex items-baseline gap-2.5">
        <span class="mono text-[11px] text-[var(--accent)]">{{ num }}</span>
        <h3 class="truncate text-[15px] font-semibold tracking-tight text-[var(--text)] transition-colors group-hover:text-[var(--accent)]">
          {{ project.name }}
        </h3>
        <span
          v-if="isForkProject(project)"
          class="tag shrink-0 !gap-1 !px-1.5 !py-0 !text-[10px]"
          :title="`${t('本项目 Fork 自')} ${upstreamName(project.upstream_repo)}${t('，在其基础上二次开发')}`"
        >
          <GitFork :size="9" /> Fork
        </span>
      </div>
      <p class="mt-1.5 line-clamp-2 pl-[26px] text-[13px] leading-[1.7] text-[var(--muted)]">
        {{ project.summary || project.excerpt || t('暂无简介') }}
      </p>

      <div class="mt-3 flex flex-wrap gap-1.5 pl-[26px]">
        <span v-for="t in tags" :key="t" class="tag">{{ t }}</span>
        <span v-if="moreTags" class="tag">+{{ moreTags }}</span>
      </div>

      <div class="mono mt-4 flex items-center gap-3 border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--muted)]">
        <span class="inline-flex items-center gap-1.5">
          <span class="h-1.5 w-1.5 rounded-full" :style="{ background: statusColor }" aria-hidden="true" />
          {{ statusLabel(project.status) }}
        </span>
        <span v-if="categoryLabel(project.category)" class="hidden lg:inline">{{ categoryLabel(project.category) }}</span>
        <span class="ml-auto inline-flex items-center gap-1" :aria-label="`${project.stars ?? 0} stars`">
          <Star :size="11" /> {{ project.stars ?? 0 }}
        </span>
        <span v-if="project.language">{{ project.language }}</span>
        <span class="hidden sm:inline">{{ relativeTime(project.updated_at) }}</span>
      </div>
    </div>
  </RouterLink>
</template>
