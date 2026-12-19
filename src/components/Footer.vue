<script setup lang="ts">
import { useSiteStore } from '../stores/site'
const site = useSiteStore()
</script>

<template>
  <footer class="mt-20 border-t border-[var(--border)]">
    <div class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-[12px] text-[var(--muted)] sm:flex-row sm:px-6">
      <p>{{ site.settings.site_footer || 'Built with Vue 3 + Hono on Cloudflare Workers' }}</p>
      <div class="flex items-center gap-4">
        <a v-if="site.settings.social_github" :href="site.settings.social_github" target="_blank" rel="noopener" class="hover:text-[var(--text)]">GitHub</a>
        <a v-if="site.settings.social_email" :href="`mailto:${site.settings.social_email}`" class="hover:text-[var(--text)]">Email</a>
        <a href="/rss.xml" target="_blank" rel="noopener" class="hover:text-[var(--text)]">RSS</a>
        <RouterLink to="/login" class="hover:text-[var(--text)]">后台登录</RouterLink>
      </div>
    </div>
  </footer>
</template>
