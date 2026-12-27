<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Search,
  LayoutDashboard,
  FolderGit2,
  History,
  Image as ImageIcon,
  ScrollText,
  Github,
  Cloud,
  Sparkles,
  Settings,
  ShieldCheck,
  Plus,
  RefreshCw,
  SunMoon,
  ExternalLink,
  LogOut,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
} from 'lucide-vue-next'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/auth'
import { originFromEvent, useTheme } from '../lib/theme'
import { useI18n } from '../lib/i18n'
import { toast, toastError } from '../lib/toast'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void }>()

const router = useRouter()
const auth = useAuthStore()
const { toggleTheme } = useTheme()
const { t, lang } = useI18n()

const q = ref('')
const activeIndex = ref(0)
const inputEl = ref<HTMLInputElement | null>(null)
const projects = ref<any[]>([])
const projectsLoaded = ref(false)
const loadingProjects = ref(false)

type Item = {
  key: string
  group: string
  label: string
  hint?: string
  icon: any
  run: (e?: MouseEvent) => void | Promise<void>
  tone?: string
}

function go(to: string) {
  router.push(to)
}

const close = () => emit('update:open', false)

const pages: Item[] = [
  { key: 'page-dashboard', group: '页面', label: '概览', hint: '数据与最近动态', icon: LayoutDashboard, run: () => go('/admin') },
  { key: 'page-projects', group: '页面', label: '项目管理', hint: '列表、批量操作', icon: FolderGit2, run: () => go('/admin/projects') },
  { key: 'page-changelogs', group: '页面', label: '更新日志', hint: '跨项目时间线', icon: History, run: () => go('/admin/changelogs') },
  { key: 'page-assets', group: '页面', label: '媒体库', hint: 'R2 图片资源', icon: ImageIcon, run: () => go('/admin/assets') },
  { key: 'page-health', group: '页面', label: '项目巡检', hint: '信息完整度与链接检测', icon: ShieldCheck, run: () => go('/admin/health') },
  { key: 'page-github', group: '页面', label: 'GitHub 管理', hint: '仓库、贡献、组织', icon: Github, run: () => go('/admin/github') },
  { key: 'page-cf', group: '页面', label: 'Cloudflare', hint: 'Workers、Pages、DNS', icon: Cloud, run: () => go('/admin/cloudflare') },
  { key: 'page-ai', group: '页面', label: 'MCP 与 AI', hint: '模型配置与工具', icon: Sparkles, run: () => go('/admin/ai') },
  { key: 'page-logs', group: '页面', label: '操作日志', hint: '审计记录', icon: ScrollText, run: () => go('/admin/logs') },
  { key: 'page-settings', group: '页面', label: '站点设置', hint: '站点信息与外观', icon: Settings, run: () => go('/admin/settings') },
]

async function syncReleases() {
  try {
    const res = await api<{ inserted: number; skipped: number; projects: number; failed: number }>(
      '/api/admin/github/sync-releases',
      { method: 'POST', body: JSON.stringify({}) },
    )
    toast(lang.value === 'en' ? `Checked ${res.projects} repos: ${res.inserted} added, ${res.skipped} skipped` : `检查 ${res.projects} 个仓库：新增 ${res.inserted} 条，跳过 ${res.skipped} 条`, 'success')
  } catch (e) {
    toastError(e, t('同步更新日志失败'))
  }
}

const actions: Item[] = [
  { key: 'act-new', group: '快捷操作', label: '新建项目', hint: '打开空白项目表单', icon: Plus, run: () => go('/admin/projects/new') },
  { key: 'act-sync', group: '快捷操作', label: '同步 GitHub Releases 到更新日志', hint: '遍历已关联仓库', icon: RefreshCw, run: syncReleases },
  { key: 'act-theme', group: '快捷操作', label: '切换浅色 / 深色主题', hint: '立即切换外观', icon: SunMoon, run: (e?: MouseEvent) => toggleTheme(originFromEvent(e)) },
  { key: 'act-site', group: '快捷操作', label: '打开前台首页', hint: '新窗口打开', icon: ExternalLink, run: () => window.open('/', '_blank') },
  {
    key: 'act-logout',
    group: '快捷操作',
    label: '退出登录',
    hint: '结束当前会话',
    icon: LogOut,
    run: async () => {
      await auth.logout()
      toast(t('已退出登录'), 'success')
      router.push('/login')
    },
  },
]

async function ensureProjects() {
  if (projectsLoaded.value || loadingProjects.value) return
  loadingProjects.value = true
  try {
    const data = await api<{ list: any[] }>('/api/admin/projects')
    projects.value = data.list
    projectsLoaded.value = true
  } catch {
    /* 命令面板里的项目检索失败不阻塞其它入口 */
  } finally {
    loadingProjects.value = false
  }
}

const items = computed<Item[]>(() => {
  const kw = q.value.trim().toLowerCase()
  const match = (s: string) => !kw || s.toLowerCase().includes(kw)
  const result: Item[] = []
  const pageItems = pages.filter((p) => match(`${p.label} ${t(p.label)} ${p.hint || ''} ${t(p.hint || '')}`))
  if (pageItems.length) result.push(...pageItems)
  const projItems = projects.value
    .filter((p) => match(`${p.name} ${p.slug} ${p.summary || ''}`))
    .slice(0, kw ? 8 : 5)
    .map<Item>((p) => ({
      key: `project-${p.id}`,
      group: '项目',
      label: p.name,
      hint: `/${p.slug} · ${p.visibility === 'public' ? t('公开') : t('私有')}`,
      icon: FolderGit2,
      run: () => go(`/admin/projects/${p.id}/edit`),
    }))
  if (projItems.length) result.push(...projItems)
  const actionItems = actions.filter((a) => match(`${a.label} ${t(a.label)} ${a.hint || ''} ${t(a.hint || '')}`))
  if (actionItems.length) result.push(...actionItems)
  // 英文模式下分组标题也要翻译
  const localize = (it: Item): Item => ({ ...it, group: t(it.group), label: it.key.startsWith('project-') ? it.label : t(it.label), hint: it.key.startsWith('project-') ? it.hint : t(it.hint || '') })
  return result.slice(0, 30).map(localize)
  return result.slice(0, 30)
})

const grouped = computed(() => {
  const map = new Map<string, { item: Item; index: number }[]>()
  items.value.forEach((item, index) => {
    if (!map.has(item.group)) map.set(item.group, [])
    map.get(item.group)!.push({ item, index })
  })
  return Array.from(map.entries())
})

watch(q, () => {
  activeIndex.value = 0
})

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    q.value = ''
    activeIndex.value = 0
    ensureProjects()
    await nextTick()
    inputEl.value?.focus()
  },
)

function move(delta: number) {
  const n = items.value.length
  if (!n) return
  activeIndex.value = (activeIndex.value + delta + n) % n
  nextTick(() => {
    document.getElementById(`cmdk-item-${activeIndex.value}`)?.scrollIntoView({ block: 'nearest' })
  })
}

async function runActive() {
  const item = items.value[activeIndex.value]
  if (!item) return
  close()
  await item.run()
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    move(1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    move(-1)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    runActive()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="fixed inset-0 z-[100] flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-[2px]"
        @click.self="close"
      >
        <div
          class="w-full max-w-[580px] overflow-hidden rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[0_24px_70px_-18px_rgba(0,0,0,0.65)]"
          role="dialog"
          :aria-label="t('命令面板')"
          @keydown="onKeydown"
        >
          <div class="flex items-center gap-3 border-b border-[var(--border)] px-4">
            <Search :size="16" class="shrink-0 text-[var(--muted)]" />
            <input
              ref="inputEl"
              v-model="q"
              class="cmdk-input h-12 flex-1 bg-transparent text-[14px] text-[var(--text)] outline-none placeholder:text-[var(--muted)]"
              :placeholder="t('搜索页面、项目，或输入操作…')"
              autocomplete="off"
              spellcheck="false"
            />
            <span class="kbd">ESC</span>
          </div>

          <div class="max-h-[360px] overflow-auto p-2">
            <template v-if="items.length">
              <div v-for="[group, entries] in grouped" :key="group" class="mb-1">
                <div class="px-2.5 pb-1 pt-2 text-[11px] font-medium text-[var(--muted)]">{{ group }}</div>
                <button
                  v-for="{ item, index } in entries"
                  :id="`cmdk-item-${index}`"
                  :key="item.key"
                  type="button"
                  class="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] transition-colors"
                  :class="index === activeIndex ? 'bg-[var(--accent-soft)] text-[var(--text)]' : 'text-[var(--text-2)] hover:bg-[var(--surface-2)]'"
                  @mouseenter="activeIndex = index"
                  @click="close(); item.run($event)"
                >
                  <span
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)]"
                    :class="index === activeIndex ? 'text-[var(--accent)]' : 'text-[var(--muted)]'"
                  >
                    <component :is="item.icon" :size="14" />
                  </span>
                  <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
                  <span v-if="item.hint" class="hidden truncate text-[11px] text-[var(--muted)] sm:inline">{{ item.hint }}</span>
                  <CornerDownLeft v-if="index === activeIndex" :size="12" class="shrink-0 text-[var(--accent)]" />
                </button>
              </div>
            </template>
            <div v-else class="flex flex-col items-center gap-2 px-4 py-10 text-center text-[13px] text-[var(--muted)]">
              <Search :size="20" class="opacity-50" />
              <span>{{ t('没有找到匹配的页面或项目') }}</span>
            </div>
          </div>

          <div class="flex items-center gap-4 border-t border-[var(--border)] px-4 py-2.5 text-[11px] text-[var(--muted)]">
            <span class="inline-flex items-center gap-1"><ArrowUp :size="11" /><ArrowDown :size="11" /> {{ t('选择') }}</span>
            <span class="inline-flex items-center gap-1"><CornerDownLeft :size="11" /> {{ t('打开') }}</span>
            <span class="ml-auto">{{ t('共') }} {{ items.length }} {{ t('项') }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
