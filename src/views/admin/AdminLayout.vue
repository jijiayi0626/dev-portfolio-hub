<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  LayoutDashboard,
  FolderGit2,
  Github,
  Cloud,
  Sparkles,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Terminal,
} from 'lucide-vue-next'
import { useAuthStore } from '../../stores/auth'
import { useSiteStore } from '../../stores/site'
import { toast } from '../../lib/toast'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const site = useSiteStore()
const drawer = ref(false)

const nav = [
  { to: '/admin', label: '概览', icon: LayoutDashboard, exact: true },
  { to: '/admin/projects', label: '项目管理', icon: FolderGit2 },
  { to: '/admin/github', label: 'GitHub 管理', icon: Github },
  { to: '/admin/cloudflare', label: 'Cloudflare', icon: Cloud },
  { to: '/admin/ai', label: 'MCP 与 AI', icon: Sparkles },
  { to: '/admin/settings', label: '站点设置', icon: Settings },
]

const active = (item: any) => (item.exact ? route.path === item.to : route.path.startsWith(item.to))

async function logout() {
  await auth.logout()
  toast('已退出登录', 'success')
  router.push('/login')
}

const userName = computed(() => auth.user?.name || 'admin')
</script>

<template>
  <div class="flex min-h-screen">
    <!-- 侧边栏（桌面） -->
    <aside class="fixed inset-y-0 left-0 z-40 hidden w-[220px] flex-col border-r border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] backdrop-blur-xl lg:flex">
      <div class="flex h-14 items-center gap-2.5 border-b border-[var(--border)] px-4">
        <span class="flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--surface-2)]">
          <Terminal :size="14" class="text-[var(--accent)]" />
        </span>
        <span class="text-[13px] font-semibold">控制台</span>
      </div>
      <nav class="flex-1 space-y-1 p-3">
        <RouterLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-[13px] transition"
          :class="active(item) ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent)]' : 'text-[var(--text-2)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'"
        >
          <component :is="item.icon" :size="15" />
          {{ item.label }}
        </RouterLink>
      </nav>
      <div class="space-y-1 border-t border-[var(--border)] p-3">
        <a href="/" target="_blank" class="flex items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-[13px] text-[var(--text-2)] hover:bg-[var(--surface-2)]">
          <ExternalLink :size="15" /> 查看前台
        </a>
        <button class="flex w-full items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-[13px] text-[var(--text-2)] hover:bg-[var(--surface-2)]" @click="logout">
          <LogOut :size="15" /> 退出登录
        </button>
      </div>
    </aside>

    <!-- 移动端抽屉 -->
    <Transition name="fade">
      <div v-if="drawer" class="fixed inset-0 z-50 lg:hidden">
        <div class="absolute inset-0 bg-black/60" @click="drawer = false" />
        <aside class="absolute inset-y-0 left-0 flex w-[240px] flex-col border-r border-[var(--border)] bg-[var(--surface)]">
          <div class="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
            <span class="text-[13px] font-semibold">控制台</span>
            <button class="btn btn-ghost btn-sm !border-transparent" @click="drawer = false"><X :size="15" /></button>
          </div>
          <nav class="flex-1 space-y-1 p-3">
            <RouterLink
              v-for="item in nav"
              :key="item.to"
              :to="item.to"
              class="flex items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-[13px]"
              :class="active(item) ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent)]' : 'text-[var(--text-2)]'"
              @click="drawer = false"
            >
              <component :is="item.icon" :size="15" /> {{ item.label }}
            </RouterLink>
          </nav>
          <div class="border-t border-[var(--border)] p-3">
            <button class="flex w-full items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-[13px] text-[var(--text-2)]" @click="logout">
              <LogOut :size="15" /> 退出登录
            </button>
          </div>
        </aside>
      </div>
    </Transition>

    <!-- 主区域 -->
    <div class="flex min-w-0 flex-1 flex-col lg:pl-[220px]">
      <header class="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_85%,transparent)] px-4 backdrop-blur-xl sm:px-6">
        <button class="btn btn-ghost btn-sm !border-transparent lg:hidden" @click="drawer = true"><Menu :size="17" /></button>
        <span class="text-[13px] text-[var(--muted)]">{{ site.settings.site_name }} · 管理后台</span>
        <div class="ml-auto flex items-center gap-2">
          <div class="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[11px] font-semibold uppercase text-[var(--accent)]">
            {{ userName.charAt(0) }}
          </div>
          <span class="text-[12px] text-[var(--text-2)]">{{ userName }}</span>
        </div>
      </header>
      <main class="min-w-0 flex-1 p-4 sm:p-6">
        <RouterView />
      </main>
    </div>
  </div>
</template>
