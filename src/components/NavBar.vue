<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Github, Moon, Sun, Terminal, LogIn, LayoutDashboard } from 'lucide-vue-next'
import { useSiteStore } from '../stores/site'
import { useAuthStore } from '../stores/auth'
import { useTheme } from '../lib/theme'

const site = useSiteStore()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const { theme, toggleTheme } = useTheme()

onMounted(async () => {
  await site.load()
  await auth.fetchMe()
})
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-xl">
    <div class="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
      <RouterLink to="/" class="flex items-center gap-2.5 shrink-0">
        <span class="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)]">
          <Terminal :size="14" class="text-[var(--accent)]" />
        </span>
        <span class="text-[13px] font-semibold tracking-tight">{{ site.settings.site_name || 'Dev Portfolio' }}</span>
      </RouterLink>

      <nav class="ml-2 hidden items-center gap-1 sm:flex">
        <RouterLink
          to="/"
          class="rounded-lg px-2.5 py-1.5 text-[13px] text-[var(--text-2)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          :class="{ 'bg-[var(--surface-2)] !text-[var(--text)]': route.path === '/' }"
        >
          项目
        </RouterLink>
        <RouterLink
          to="/about"
          class="rounded-lg px-2.5 py-1.5 text-[13px] text-[var(--text-2)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          :class="{ 'bg-[var(--surface-2)] !text-[var(--text)]': route.path === '/about' }"
        >
          关于
        </RouterLink>
      </nav>

      <div class="ml-auto flex items-center gap-1.5">
        <a
          v-if="site.settings.social_github"
          :href="site.settings.social_github"
          target="_blank"
          rel="noopener"
          class="btn btn-ghost btn-sm !border-transparent"
          aria-label="GitHub"
        >
          <Github :size="15" />
        </a>
        <button class="btn btn-ghost btn-sm !border-transparent" aria-label="切换主题" @click="toggleTheme">
          <Sun v-if="theme === 'dark'" :size="15" />
          <Moon v-else :size="15" />
        </button>
        <button
          v-if="auth.user"
          class="btn btn-sm"
          @click="router.push('/admin')"
        >
          <LayoutDashboard :size="14" />
          <span class="hidden sm:inline">后台</span>
        </button>
        <button v-else class="btn btn-sm" @click="router.push('/login')">
          <LogIn :size="14" />
          <span class="hidden sm:inline">登录</span>
        </button>
      </div>
    </div>
  </header>
</template>
