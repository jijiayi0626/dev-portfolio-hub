<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, Pin, Star } from 'lucide-vue-next'
import { gradientFor, statusLabel, relativeTime } from '../lib/format'

const props = defineProps<{ project: any }>()

const cover = computed(() => props.project.cover_image || '')
const gradient = computed(() => gradientFor(props.project.slug || props.project.name))
const initial = computed(() => (props.project.name || '?').trim().charAt(0).toUpperCase())
const tags = computed(() => (props.project.tech_stack || []).slice(0, 4))
const moreTags = computed(() => Math.max(0, (props.project.tech_stack || []).length - 4))
</script>

<template>
  <RouterLink
    :to="`/project/${project.slug}`"
    class="card card-hover group flex flex-col overflow-hidden"
  >
    <div class="relative aspect-[16/9] overflow-hidden border-b border-[var(--border)]">
      <img
        v-if="cover"
        :src="cover"
        :alt="project.name"
        loading="lazy"
        class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
      />
      <div
        v-else
        class="flex h-full w-full items-center justify-center"
        :style="{ background: gradient }"
      >
        <span class="mono text-4xl font-bold text-white/85">{{ initial }}</span>
      </div>

      <div class="absolute left-3 top-3 flex items-center gap-1.5">
        <span v-if="project.pinned" class="flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] text-white backdrop-blur">
          <Pin :size="11" /> 置顶
        </span>
      </div>
      <div class="absolute right-3 top-3">
        <span class="pill !bg-black/55 !text-white backdrop-blur !border-white/15">
          <span class="pill-dot" /> {{ statusLabel(project.status) }}
        </span>
      </div>
    </div>

    <div class="flex flex-1 flex-col p-4">
      <div class="flex items-start justify-between gap-2">
        <h3 class="text-[15px] font-semibold tracking-tight text-[var(--text)]">{{ project.name }}</h3>
        <ArrowUpRight :size="15" class="mt-0.5 shrink-0 text-[var(--muted)] transition group-hover:text-[var(--accent)]" />
      </div>
      <p class="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[var(--muted)]">
        {{ project.summary || project.excerpt || '暂无简介' }}
      </p>

      <div class="mt-3 flex flex-wrap gap-1.5">
        <span v-for="t in tags" :key="t" class="tag">{{ t }}</span>
        <span v-if="moreTags" class="tag">+{{ moreTags }}</span>
      </div>

      <div class="mt-auto flex items-center gap-3 pt-4 text-[12px] text-[var(--muted)]">
        <span class="inline-flex items-center gap-1">
          <Star :size="12" />
          {{ project.stars ?? 0 }}
        </span>
        <span v-if="project.language">{{ project.language }}</span>
        <span class="ml-auto">{{ relativeTime(project.updated_at) }}更新</span>
      </div>
    </div>
  </RouterLink>
</template>
