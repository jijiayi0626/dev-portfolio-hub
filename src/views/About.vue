<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Github, Mail, Terminal, Cpu, Database, Cloud } from 'lucide-vue-next'
import { useSiteStore } from '../stores/site'
import { api } from '../lib/api'

const site = useSiteStore()
const info = ref<{ user: any; stats: any } | null>(null)

onMounted(async () => {
  site.load()
  try {
    info.value = await api('/api/admin/github/overview')
  } catch {
    /* 未登录时不展示 GitHub 统计 */
  }
})
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 pt-14 sm:px-6">
    <p class="mono mb-4 text-[12px] text-[var(--accent)]">ABOUT</p>
    <h1 class="text-[32px] font-semibold tracking-tight sm:text-[40px]">关于这个站</h1>
    <p class="mt-5 text-[15px] leading-relaxed text-[var(--text-2)]">{{ site.settings.site_bio }}</p>

    <div class="mt-10 grid gap-4 sm:grid-cols-3">
      <div class="card p-5">
        <Terminal :size="18" class="text-[var(--accent)]" />
        <h3 class="mt-3 text-[14px] font-semibold">Vue 3 + Vite</h3>
        <p class="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">前台作品展示与后台管理都在这一个 SPA 里。</p>
      </div>
      <div class="card p-5">
        <Cloud :size="18" class="text-[var(--accent)]" />
        <h3 class="mt-3 text-[14px] font-semibold">Cloudflare Workers</h3>
        <p class="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">前端静态资源与 API 跑在同一个 Worker 上，一次部署全部上线。</p>
      </div>
      <div class="card p-5">
        <Database :size="18" class="text-[var(--accent)]" />
        <h3 class="mt-3 text-[14px] font-semibold">D1 · R2 · KV</h3>
        <p class="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">项目数据存 D1，图片放 R2，会话与缓存用 KV。</p>
      </div>
    </div>

    <div class="card mt-6 flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
      <div class="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
        <Cpu :size="20" class="text-[var(--accent)]" />
      </div>
      <div class="flex-1">
        <h3 class="text-[15px] font-semibold">{{ site.settings.site_name }}</h3>
        <p class="mt-0.5 text-[13px] text-[var(--muted)]">{{ site.settings.site_tagline }}</p>
      </div>
      <div class="flex gap-2">
        <a v-if="site.settings.social_github" :href="site.settings.social_github" target="_blank" rel="noopener" class="btn"><Github :size="14" /> GitHub</a>
        <a v-if="site.settings.social_email" :href="`mailto:${site.settings.social_email}`" class="btn"><Mail :size="14" /> 邮箱</a>
      </div>
    </div>

    <p class="mt-10 text-center text-[12px] text-[var(--muted)]">
      本站开源，部署在自己的 Cloudflare Workers 上 · 项目数据可在后台实时编辑
    </p>
  </div>
</template>
