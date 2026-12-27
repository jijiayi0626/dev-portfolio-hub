<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Search, Star, FolderGit2, Github, ArrowUpRight, X, GitFork } from 'lucide-vue-next'
import { api } from '../lib/api'
import { useSiteStore } from '../stores/site'
import ProjectCard from '../components/ProjectCard.vue'
import { CATEGORY_OPTIONS, STATUS_OPTIONS, isForkProject } from '../lib/format'
import { useI18n } from '../lib/i18n'

const site = useSiteStore()
const { t, lang } = useI18n()
const loading = ref(true)
const projects = ref<any[]>([])
const q = ref('')
const status = ref('')
const tech = ref('')
const category = ref('')
const source = ref('')

const year = new Date().getFullYear()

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
  return Array.from(set).slice(0, 14)
})

const allCategories = computed(() =>
  CATEGORY_OPTIONS.filter((c) => projects.value.some((p) => p.category === c.value)),
)

/** 搜索 + 技术 + 分类后的集合（不含状态与来源），用于计算各来源数量 */
const preFiltered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  return projects.value.filter((p) => {
    if (tech.value && !(p.tech_stack || []).includes(tech.value)) return false
    if (category.value && p.category !== category.value) return false
    if (kw) {
      const hay = `${p.name} ${p.summary} ${p.excerpt || ''} ${(p.tech_stack || []).join(' ')}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

/** 再叠加来源筛选（原创 / Fork），用于各状态的数量 */
const baseFiltered = computed(() => {
  if (!source.value) return preFiltered.value
  return preFiltered.value.filter((p) => (source.value === 'fork' ? isForkProject(p) : !isForkProject(p)))
})

const filtered = computed(() => {
  if (!status.value) return baseFiltered.value
  return baseFiltered.value.filter((p) => p.status === status.value)
})

const statusTabs = computed(() => {
  const tabs: { value: string; label: string; count: number }[] = [{ value: '', label: t('全部'), count: baseFiltered.value.length }]
  for (const s of STATUS_OPTIONS) {
    tabs.push({
      value: s.value,
      label: t(s.label),
      count: baseFiltered.value.filter((p) => p.status === s.value).length,
    })
  }
  return tabs
})

const sourceOptions = computed(() => {
  const total = preFiltered.value.length
  const forks = preFiltered.value.filter(isForkProject).length
  return [
    { value: '', label: t('全部'), count: total },
    { value: 'original', label: t('原创'), count: total - forks },
    { value: 'fork', label: t('Fork 二开'), count: forks },
  ]
})

const stats = computed(() => {
  const fork = projects.value.filter(isForkProject).length
  return {
    total: projects.value.length,
    original: projects.value.length - fork,
    fork,
    stars: projects.value.reduce((s, p) => s + (p.stars || 0), 0),
  }
})

const hasFilter = computed(() => !!q.value || !!status.value || !!tech.value || !!category.value || !!source.value)
function clearFilters() {
  q.value = ''
  status.value = ''
  tech.value = ''
  category.value = ''
  source.value = ''
}
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 sm:px-6">
    <!-- 报头 -->
    <section class="border-b border-[var(--border)] pb-2 pt-12 sm:pt-16">
      <div class="mono flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-[var(--muted)]">
        <span class="inline-flex items-center gap-2">
          <span class="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
          {{ site.settings.site_name || 'Dev Portfolio' }} — Index
        </span>
        <span class="hidden sm:inline">Issue {{ year }} / {{ t('持续更新') }}</span>
      </div>

      <div class="mt-8 grid gap-8 lg:grid-cols-12 lg:gap-10">
        <h1 class="display reveal text-[38px] sm:text-[54px] lg:col-span-8 lg:text-[64px]">
          {{ site.settings.site_tagline || (lang === 'en' ? 'Putting my projects on display, properly.' : '把做过的项目，认真摆出来。') }}
        </h1>

        <div class="reveal self-end lg:col-span-4 lg:border-l lg:border-[var(--border)] lg:pl-8" style="--i: 2">
          <p class="text-[14px] leading-[1.9] text-[var(--text-2)]">
            {{ site.settings.site_bio }}
          </p>
          <div class="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
            <a
              v-if="site.settings.social_github"
              :href="site.settings.social_github"
              target="_blank"
              rel="noopener"
              class="group inline-flex items-center gap-1.5 font-medium text-[var(--text)]"
            >
              <Github :size="14" />
              GitHub
              <ArrowUpRight :size="13" class="text-[var(--muted)] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
            </a>
            <span class="h-3 w-px bg-[var(--border-strong)]" aria-hidden="true" />
            <RouterLink to="/about" class="text-[var(--muted)] underline-offset-4 transition-colors hover:text-[var(--text)] hover:underline">
              {{ t('关于这个站') }}
            </RouterLink>
          </div>
        </div>
      </div>

      <!-- 数据行：编辑式账目，区分原创与 Fork 二开 -->
      <dl class="mt-12 grid grid-cols-2 border-t border-[var(--border)] sm:grid-cols-4">
        <div class="py-5 pr-4 sm:pr-8">
          <dt class="eyebrow flex items-center gap-1.5"><FolderGit2 :size="11" /> {{ t('公开展示') }}</dt>
          <dd class="mono mt-2 text-[30px] font-medium leading-none tracking-tight sm:text-[36px]">{{ stats.total }}</dd>
        </div>
        <div class="border-l border-[var(--border)] py-5 pl-4 pr-4 sm:pl-8">
          <dt class="eyebrow">{{ t('原创项目') }}</dt>
          <dd class="mono mt-2 text-[30px] font-medium leading-none tracking-tight sm:text-[36px]">{{ stats.original }}</dd>
        </div>
        <div class="border-t border-[var(--border)] py-5 pr-4 sm:border-l sm:border-t-0 sm:pl-8">
          <dt class="eyebrow flex items-center gap-1.5"><GitFork :size="11" /> {{ t('Fork 二开') }}</dt>
          <dd class="mono mt-2 text-[30px] font-medium leading-none tracking-tight sm:text-[36px]">{{ stats.fork }}</dd>
        </div>
        <div class="border-l border-t border-[var(--border)] py-5 pl-4 sm:border-t-0 sm:pl-8">
          <dt class="eyebrow flex items-center gap-1.5"><Star :size="11" /> {{ t('累计 Star') }}</dt>
          <dd class="mono mt-2 text-[30px] font-medium leading-none tracking-tight sm:text-[36px]">{{ stats.stars }}</dd>
        </div>
      </dl>
    </section>

    <!-- 索引 -->
    <section class="pt-10">
      <div class="flex items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <h2 class="display text-[22px] sm:text-[26px]">
          <span class="mono mr-2 align-middle text-[12px] font-normal text-[var(--accent)]">01</span>{{ t('项目索引') }}
        </h2>
        <p class="mono text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">
          {{ filtered.length }} / {{ projects.length }} {{ t('项') }}
        </p>
      </div>

      <!-- 筛选：状态用下划线标签，搜索与技术用方角输入 -->
      <div class="flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
        <div class="flex flex-wrap items-center gap-x-5 gap-y-1" role="tablist" :aria-label="t('按状态筛选')">
          <button
            v-for="tab in statusTabs"
            :key="tab.value || 'all'"
            role="tab"
            :aria-selected="status === tab.value"
            class="relative pb-1.5 text-[13px] transition-colors"
            :class="status === tab.value ? 'text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text-2)]'"
            @click="status = tab.value"
          >
            {{ tab.label }}
            <span class="mono ml-1 text-[10px] text-[var(--muted)]">{{ tab.count }}</span>
            <span
              v-if="status === tab.value"
              class="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--accent)]"
              aria-hidden="true"
            />
          </button>
        </div>

        <div class="flex items-center gap-2">
          <div class="relative w-full md:w-[220px]">
            <Search :size="14" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              v-model="q"
              class="input !py-2 !pl-9 !text-[13px]"
              :placeholder="t('搜索项目、简介或技术…')"
              :aria-label="t('搜索项目')"
            />
          </div>
          <select v-model="tech" class="select !w-[132px] !py-2" :aria-label="t('按技术栈筛选')">
            <option value="">{{ t('全部技术') }}</option>
            <option v-for="t in allTechs" :key="t" :value="t">{{ t }}</option>
          </select>
          <button
            v-if="hasFilter"
            class="btn btn-ghost btn-sm !px-2"
            :aria-label="t('清空筛选')"
            :title="t('清空筛选')"
            @click="clearFilters"
          >
            <X :size="14" />
          </button>
        </div>
      </div>

      <!-- 第二行：分类 + 原创 / Fork 来源切换 -->
      <div class="-mt-1 flex flex-wrap items-center gap-2.5 pb-5">
        <select v-model="category" class="select !w-[140px] !py-1.5 !text-[12.5px]" :aria-label="t('按分类筛选')">
          <option value="">{{ t('全部分类') }}</option>
          <option v-for="c in allCategories" :key="c.value" :value="c.value">{{ c.label }}</option>
        </select>
        <div class="inline-flex items-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-0.5" role="group" :aria-label="t('按来源筛选')">
          <button
            v-for="opt in sourceOptions"
            :key="opt.value || 'all'"
            class="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[12.5px] transition-colors"
            :class="source === opt.value ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text-2)]'"
            :aria-pressed="source === opt.value"
            @click="source = opt.value"
          >
            {{ opt.label }}
            <span class="mono text-[10px] opacity-70">{{ opt.count }}</span>
          </button>
        </div>
        <p v-if="source === 'fork'" class="text-[12px] text-[var(--muted)]">{{ t('Fork 项目指在原开源项目基础上二次开发，卡片与详情页会标注上游仓库。') }}</p>
      </div>

      <!-- 列表 -->
      <div v-if="loading" class="grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="i in 6" :key="i" class="animate-pulse">
          <div class="aspect-[16/10] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] opacity-60" />
          <div class="mt-4 h-3 w-1/2 rounded-sm bg-[var(--surface-2)]" />
          <div class="mt-2.5 h-3 w-3/4 rounded-sm bg-[var(--surface-2)]" />
        </div>
      </div>

      <div v-else-if="filtered.length" class="grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        <ProjectCard v-for="(p, i) in filtered" :key="p.id" :project="p" :index="i" />
      </div>

      <div v-else class="flex flex-col items-center gap-3 border border-dashed border-[var(--border-strong)] px-6 py-16 text-center text-[13px] text-[var(--muted)]">
        <FolderGit2 :size="24" class="text-[var(--border-strong)]" />
        <p>{{ t('没有匹配的项目，换个关键词试试。') }}</p>
        <button class="btn btn-sm mt-1" @click="clearFilters">{{ t('清空筛选') }}</button>
      </div>
    </section>
  </div>
</template>
