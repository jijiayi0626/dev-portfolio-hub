<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Search, Star, FolderGit2, Sparkles, Github } from 'lucide-vue-next'
import { api } from '../lib/api'
import { useSiteStore } from '../stores/site'
import ProjectCard from '../components/ProjectCard.vue'
import { STATUS_OPTIONS } from '../lib/format'

const site = useSiteStore()
const loading = ref(true)
const projects = ref<any[]>([])
const q = ref('')
const status = ref('')
const tech = ref('')

onMounted(async () => {
  site.load()
  try {
    const data = await api<{ list: any[] }>('/api/public/projects')
    projects.value = data.list
  } finally {
    loading.value = false
  }
})

const allTechs = computed(() => {
  const set = new Set<string>()
  projects.value.forEach((p) => (p.tech_stack || []).forEach((t: string) => set.add(t)))
  return Array.from(set).slice(0, 12)
})

const filtered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  return projects.value.filter((p) => {
    if (status.value && p.status !== status.value) return false
    if (tech.value && !(p.tech_stack || []).includes(tech.value)) return false
    if (kw) {
      const hay = `${p.name} ${p.summary} ${p.excerpt || ''} ${(p.tech_stack || []).join(' ')}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

const stats = computed(() => ({
  total: projects.value.length,
  active: projects.value.filter((p) => p.status === 'active' || p.status === 'maintaining').length,
  stars: projects.value.reduce((s, p) => s + (p.stars || 0), 0),
}))
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 sm:px-6">
    <!-- Hero -->
    <section class="pb-10 pt-14 sm:pt-20">
      <p class="mono mb-4 inline-flex items-center gap-2 text-[12px] text-[var(--accent)]">
        <Sparkles :size="13" />
        OPEN SOURCE · SIDE PROJECTS
      </p>
      <h1 class="max-w-3xl text-[32px] font-semibold leading-[1.2] tracking-tight sm:text-[44px]">
        {{ site.settings.site_tagline || '把做过的项目，认真摆出来。' }}
      </h1>
      <p class="mt-5 max-w-2xl text-[15px] leading-relaxed text-[var(--muted)]">
        {{ site.settings.site_bio }}
      </p>

      <div class="mt-8 flex flex-wrap items-center gap-3">
        <a v-if="site.settings.social_github" :href="site.settings.social_github" target="_blank" rel="noopener" class="btn btn-primary">
          <Github :size="15" /> GitHub 主页
        </a>
        <RouterLink to="/about" class="btn">关于这个站</RouterLink>
      </div>

      <div class="mt-10 grid max-w-xl grid-cols-3 gap-3">
        <div class="card px-4 py-3">
          <div class="flex items-center gap-1.5 text-[11px] text-[var(--muted)]"><FolderGit2 :size="12" /> 公开展示</div>
          <div class="mono mt-1 text-2xl font-semibold">{{ stats.total }}</div>
        </div>
        <div class="card px-4 py-3">
          <div class="flex items-center gap-1.5 text-[11px] text-[var(--muted)]"><Sparkles :size="12" /> 在维护</div>
          <div class="mono mt-1 text-2xl font-semibold">{{ stats.active }}</div>
        </div>
        <div class="card px-4 py-3">
          <div class="flex items-center gap-1.5 text-[11px] text-[var(--muted)]"><Star :size="12" /> 累计 Star</div>
          <div class="mono mt-1 text-2xl font-semibold">{{ stats.stars }}</div>
        </div>
      </div>
    </section>

    <!-- 筛选栏 -->
    <section class="mb-5 flex flex-col gap-3">
      <div class="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div class="relative flex-1">
          <Search :size="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input v-model="q" class="input !pl-9" placeholder="搜索项目名称、简介或技术栈…" />
        </div>
        <div class="flex gap-2">
          <select v-model="status" class="select !w-[132px]" aria-label="按状态筛选">
            <option value="">全部状态</option>
            <option v-for="s in STATUS_OPTIONS" :key="s.value" :value="s.value">{{ s.label }}</option>
          </select>
          <select v-model="tech" class="select !w-[140px]" aria-label="按技术栈筛选">
            <option value="">全部技术</option>
            <option v-for="t in allTechs" :key="t" :value="t">{{ t }}</option>
          </select>
        </div>
      </div>
      <div v-if="tech" class="flex items-center gap-2 text-[12px] text-[var(--muted)]">
        技术筛选：<span class="tag">{{ tech }}</span>
        <button class="text-[var(--accent)] hover:underline" @click="tech = ''">清除</button>
      </div>
    </section>

    <!-- 列表 -->
    <section v-if="loading" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div v-for="i in 6" :key="i" class="card h-[320px] animate-pulse !bg-[var(--surface-2)] opacity-60" />
    </section>

    <section v-else-if="filtered.length" class="grid gap-4 pb-6 sm:grid-cols-2 lg:grid-cols-3">
      <ProjectCard v-for="p in filtered" :key="p.id" :project="p" />
    </section>

    <section v-else class="card flex flex-col items-center gap-2 px-6 py-16 text-center text-[13px] text-[var(--muted)]">
      <FolderGit2 :size="26" class="text-[var(--border-strong)]" />
      <p>没有匹配的项目，换个关键词试试。</p>
      <button class="btn btn-sm mt-2" @click="(q = ''), (status = ''), (tech = '')">清空筛选</button>
    </section>
  </div>
</template>
