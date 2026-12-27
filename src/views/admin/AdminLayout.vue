<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  LayoutDashboard,
  FolderGit2,
  History,
  Image as ImageIcon,
  ScrollText,
  Github,
  Cloud,
  Sparkles,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Monitor,
  Check,
  ChevronDown,
  Terminal,
  ShieldCheck,
  Clock,
  Languages,
} from 'lucide-vue-next'
import { useAuthStore } from '../../stores/auth'
import { useSiteStore } from '../../stores/site'
import { originFromEvent, useTheme, type ThemeMode } from '../../lib/theme'
import { useI18n } from '../../lib/i18n'
import { toast } from '../../lib/toast'
import { paletteOpen } from '../../lib/ui'
import CommandPalette from '../../components/CommandPalette.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const site = useSiteStore()
const { mode: themeMode, theme: resolvedTheme, setTheme } = useTheme()
const { t, lang, toggleLang } = useI18n()

const drawer = ref(false)
const themeMenu = ref(false)

const navGroups = [
  {
    label: '',
    items: [{ to: '/admin', label: '概览', icon: LayoutDashboard, exact: true }],
  },
  {
    label: '内容',
    items: [
      { to: '/admin/projects', label: '项目管理', icon: FolderGit2 },
      { to: '/admin/changelogs', label: '更新日志', icon: History },
      { to: '/admin/assets', label: '媒体库', icon: ImageIcon },
      { to: '/admin/health', label: '项目巡检', icon: ShieldCheck },
      { to: '/admin/cron', label: '定时任务', icon: Clock },
    ],
  },
  {
    label: '集成',
    items: [
      { to: '/admin/github', label: 'GitHub 管理', icon: Github },
      { to: '/admin/cloudflare', label: 'Cloudflare', icon: Cloud },
      { to: '/admin/ai', label: 'MCP 与 AI', icon: Sparkles },
    ],
  },
  {
    label: '系统',
    items: [
      { to: '/admin/logs', label: '操作日志', icon: ScrollText },
      { to: '/admin/settings', label: '站点设置', icon: Settings },
    ],
  },
]

const flatNav = navGroups.flatMap((g) => g.items)

const active = (item: any) => (item.exact ? route.path === item.to : route.path.startsWith(item.to))

const pageLabel = computed(() => {
  const sorted = [...flatNav].sort((a, b) => b.to.length - a.to.length)
  const hit = sorted.find((i) => active(i))
  if (route.path === '/admin/projects/new') return t('新建项目')
  if (route.path.endsWith('/edit')) return t('编辑项目')
  return hit ? t(hit.label) : t('后台')
})

const themeOptions: { value: ThemeMode; label: string; icon: any; hint: string }[] = [
  { value: 'light', label: '浅色', icon: Sun, hint: '明亮的白色界面' },
  { value: 'dark', label: '深色', icon: Moon, hint: '低光环境更舒适' },
  { value: 'system', label: '跟随系统', icon: Monitor, hint: '随系统外观自动切换' },
]

const themeIcon = computed(() => {
  if (themeMode.value === 'system') return Monitor
  return resolvedTheme.value === 'dark' ? Moon : Sun
})

function pickTheme(v: ThemeMode, e?: MouseEvent) {
  const origin = originFromEvent(e)
  themeMenu.value = false
  // 菜单先关闭，下一帧再切换，确保扩散中心取自被点的选项
  requestAnimationFrame(() => setTheme(v, origin))
}

async function logout() {
  await auth.logout()
  toast(t('已退出登录'), 'success')
  router.push('/login')
}

function onGlobalKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    paletteOpen.value = !paletteOpen.value
  }
}

onMounted(() => window.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKey))

const userName = computed(() => auth.user?.name || 'admin')
</script>

<template>
  <div class="min-h-screen">
    <!-- 侧边栏（桌面） -->
    <aside class="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-[var(--border)] bg-[var(--surface)] lg:flex">
      <div class="flex h-14 items-center gap-2.5 border-b border-[var(--border)] px-4">
        <span class="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[var(--accent)] text-[var(--accent-ink)] shadow-[0_2px_8px_-2px_color-mix(in_srgb,var(--accent)_60%,transparent)]">
          <Terminal :size="15" />
        </span>
        <div class="min-w-0">
          <div class="text-[13px] font-semibold leading-tight">{{ t('控制台') }}</div>
          <div class="truncate text-[11px] leading-tight text-[var(--muted)]">{{ site.settings.site_name || 'Dev Portfolio' }}</div>
        </div>
      </div>

      <nav class="flex-1 overflow-y-auto px-2.5 pb-3">
        <template v-for="group in navGroups" :key="group.label">
          <div v-if="group.label" class="px-2.5 pb-1 pt-4 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
            {{ t(group.label) }}
          </div>
          <div class="mt-1 space-y-0.5">
            <RouterLink
              v-for="item in group.items"
              :key="item.to"
              :to="item.to"
              class="relative flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] transition-colors"
              :class="active(item) ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]' : 'text-[var(--text-2)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'"
            >
              <span v-if="active(item)" class="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--accent)]" aria-hidden="true" />
              <component :is="item.icon" :size="15" :stroke-width="active(item) ? 2.2 : 1.8" />
              {{ t(item.label) }}
            </RouterLink>
          </div>
        </template>
      </nav>

      <div class="space-y-0.5 border-t border-[var(--border)] p-2.5">
        <a href="/" target="_blank" class="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] text-[var(--text-2)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]">
          <ExternalLink :size="15" /> {{ t('查看前台') }}
        </a>
        <button class="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] text-[var(--text-2)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]" @click="logout">
          <LogOut :size="15" /> {{ t('退出登录') }}
        </button>
      </div>
    </aside>

    <!-- 移动端抽屉 -->
    <Transition name="fade">
      <div v-if="drawer" class="fixed inset-0 z-50 lg:hidden">
        <div class="absolute inset-0 bg-black/55 backdrop-blur-[2px]" @click="drawer = false" />
        <aside class="absolute inset-y-0 left-0 flex w-[252px] flex-col border-r border-[var(--border)] bg-[var(--surface)]">
          <div class="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
            <span class="flex items-center gap-2 text-[13px] font-semibold">
              <span class="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[var(--accent)] text-[var(--accent-ink)]"><Terminal :size="14" /></span>
              {{ t('控制台') }}
            </span>
            <button class="btn btn-ghost btn-sm !border-transparent" @click="drawer = false"><X :size="16" /></button>
          </div>
          <nav class="flex-1 overflow-y-auto p-2.5">
            <template v-for="group in navGroups" :key="group.label">
              <div v-if="group.label" class="px-2.5 pb-1 pt-4 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--muted)]">
                {{ t(group.label) }}
              </div>
              <div class="mt-1 space-y-0.5">
                <RouterLink
                  v-for="item in group.items"
                  :key="item.to"
                  :to="item.to"
                  class="relative flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] transition-colors"
                  :class="active(item) ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]' : 'text-[var(--text-2)] hover:bg-[var(--surface-2)]'"
                  @click="drawer = false"
                >
                  <component :is="item.icon" :size="15" /> {{ t(item.label) }}
                </RouterLink>
              </div>
            </template>
          </nav>
          <div class="space-y-0.5 border-t border-[var(--border)] p-2.5">
            <a href="/" target="_blank" class="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] text-[var(--text-2)] hover:bg-[var(--surface-2)]">
              <ExternalLink :size="15" /> {{ t('查看前台') }}
            </a>
            <button class="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] text-[var(--text-2)] hover:bg-[var(--surface-2)]" @click="logout">
              <LogOut :size="15" /> {{ t('退出登录') }}
            </button>
          </div>
        </aside>
      </div>
    </Transition>

    <!-- 主区域 -->
    <div class="flex min-h-screen min-w-0 flex-col lg:pl-[232px]">
      <header class="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] px-4 backdrop-blur-xl sm:gap-3 sm:px-6">
        <button class="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-2)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)] lg:!hidden" :aria-label="t('打开菜单')" @click="drawer = true"><Menu :size="17" /></button>
        <div class="flex min-w-0 items-center gap-2 text-[13px]">
          <span class="hidden text-[var(--muted)] sm:inline">{{ t('控制台') }}</span>
          <span class="hidden text-[var(--border-strong)] sm:inline">/</span>
          <span class="truncate font-medium">{{ pageLabel }}</span>
        </div>

        <div class="ml-auto flex items-center gap-1.5 sm:gap-2">
          <!-- 命令面板入口 -->
          <button
            class="btn btn-sm !hidden h-8 !justify-between gap-3 !rounded-[8px] !border-[var(--border)] !bg-[var(--surface)] !px-2.5 text-[var(--muted)] sm:!flex sm:w-[210px]"
            :aria-label="t('命令面板')"
            @click="paletteOpen = true"
          >
            <span class="inline-flex items-center gap-1.5"><Search :size="13" /> {{ t('搜索或跳转…') }}</span>
            <span class="kbd">⌘K</span>
          </button>
          <button class="btn btn-ghost btn-sm h-8 w-8 !p-0 sm:!hidden" :aria-label="t('搜索')" @click="paletteOpen = true">
            <Search :size="16" />
          </button>

          <!-- 语言切换 -->
          <button
            class="btn btn-sm h-8 gap-1 !border-[var(--border)] !bg-[var(--surface)] !px-2"
            :title="lang === 'zh' ? '切换到 English' : '切换到中文'"
            :aria-label="lang === 'zh' ? 'Switch language: English' : '切换语言：中文'"
            @click="toggleLang"
          >
            <Languages :size="14" />
            <span class="mono text-[11px]">{{ lang === 'zh' ? '中' : 'EN' }}</span>
          </button>

          <!-- 主题切换 -->
          <div class="relative">
            <button
              class="btn btn-sm h-8 gap-1 !border-[var(--border)] !bg-[var(--surface)] !px-2"
              :aria-label="t('外观')"
              :aria-expanded="themeMenu"
              @click="themeMenu = !themeMenu"
            >
              <component :is="themeIcon" :size="14" />
              <ChevronDown :size="12" class="text-[var(--muted)]" />
            </button>
            <template v-if="themeMenu">
              <div class="fixed inset-0 z-40" @click="themeMenu = false" />
              <div class="absolute right-0 top-[calc(100%+6px)] z-50 w-[184px] rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-md)]">
                <div class="px-2 pb-1 pt-1.5 text-[10.5px] font-medium uppercase tracking-[0.1em] text-[var(--muted)]">{{ t('外观') }}</div>
                <button
                  v-for="opt in themeOptions"
                  :key="opt.value"
                  class="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left text-[13px] transition-colors"
                  :class="themeMode === opt.value ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-2)] hover:bg-[var(--surface-2)]'"
                  @click="pickTheme(opt.value, $event)"
                >
                  <component :is="opt.icon" :size="14" />
                  <span class="flex-1">{{ t(opt.label) }}</span>
                  <Check v-if="themeMode === opt.value" :size="13" />
                </button>
              </div>
            </template>
          </div>

          <!-- 用户 -->
          <div class="ml-0.5 flex items-center gap-2 border-l border-[var(--border)] pl-2 sm:pl-3">
            <div class="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[11px] font-semibold uppercase text-[var(--accent)]">
              {{ userName.charAt(0) }}
            </div>
            <span class="hidden text-[12px] text-[var(--text-2)] sm:inline">{{ userName }}</span>
          </div>
        </div>
      </header>

      <main class="min-w-0 flex-1 p-4 sm:p-6 lg:p-7">
        <RouterView />
      </main>
    </div>

    <CommandPalette v-model:open="paletteOpen" />
  </div>
</template>
