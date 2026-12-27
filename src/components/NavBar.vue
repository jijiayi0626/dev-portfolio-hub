<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Github, Moon, Sun, LogIn, LayoutDashboard, Languages } from 'lucide-vue-next'
import { useSiteStore } from '../stores/site'
import { useAuthStore } from '../stores/auth'
import { originFromEvent, useTheme } from '../lib/theme'
import { useI18n } from '../lib/i18n'

const site = useSiteStore()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const { theme, toggleTheme } = useTheme()
const { t, lang, toggleLang } = useI18n()

const links = [
  { to: '/', label: '项目' },
  { to: '/updates', label: '动态' },
  { to: '/about', label: '关于' },
]

const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to))

onMounted(async () => {
  await site.load()
  await auth.fetchMe()
})
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_84%,transparent)] backdrop-blur-xl">
    <div class="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
      <RouterLink to="/" class="flex shrink-0 items-center gap-2.5" :aria-label="t('首页')">
        <span class="block h-3 w-3 rounded-[4px] bg-[var(--accent)]" aria-hidden="true" />
        <span class="mono max-w-[72px] truncate text-[12px] font-medium uppercase tracking-[0.12em] sm:max-w-none">
          {{ site.settings.site_name || 'Dev Portfolio' }}
        </span>
      </RouterLink>

      <nav class="flex shrink-0 items-center gap-3.5 sm:ml-4 sm:gap-5">
        <RouterLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="relative py-1 text-[13px] transition-colors"
          :class="isActive(l.to) ? 'text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text-2)]'"
        >
          {{ t(l.label) }}
          <span
            v-if="isActive(l.to)"
            class="absolute -bottom-[1px] left-0 right-0 h-[2px] bg-[var(--accent)]"
            aria-hidden="true"
          />
        </RouterLink>
      </nav>

      <div class="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
        <a
          v-if="site.settings.social_github"
          :href="site.settings.social_github"
          target="_blank"
          rel="noopener"
          class="btn btn-ghost btn-sm"
          aria-label="GitHub"
        >
          <Github :size="15" />
        </a>
        <button class="btn btn-ghost btn-sm" :title="lang === 'zh' ? '切换到 English' : '切换到中文'" :aria-label="lang === 'zh' ? 'Switch language: English' : '切换语言：中文'" @click="toggleLang">
          <Languages :size="15" />
        </button>
        <button class="btn btn-ghost btn-sm" :title="theme === 'dark' ? t('切换到浅色') : t('切换到深色')" :aria-label="t('切换主题')" @click="toggleTheme(originFromEvent($event))">
          <Sun v-if="theme === 'dark'" :size="15" />
          <Moon v-else :size="15" />
        </button>
        <button v-if="auth.user" class="btn btn-sm !px-2 sm:ml-2 sm:!px-3" @click="router.push('/admin')">
          <LayoutDashboard :size="13" />
          <span class="hidden sm:inline">{{ t('后台') }}</span>
        </button>
        <button v-else class="btn btn-sm !px-2 sm:ml-2 sm:!px-3" @click="router.push('/login')">
          <LogIn :size="13" />
          <span class="hidden sm:inline">{{ t('登录') }}</span>
        </button>
      </div>
    </div>
  </header>
</template>
