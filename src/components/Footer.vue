<script setup lang="ts">
import { useSiteStore } from '../stores/site'
import { useI18n } from '../lib/i18n'
const site = useSiteStore()
const { t } = useI18n()
const year = new Date().getFullYear()
</script>

<template>
  <footer class="mt-24 border-t border-[var(--border)]">
    <div class="mx-auto max-w-6xl px-4 sm:px-6">
      <div class="flex flex-col gap-6 py-9 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div class="mono text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">
            © {{ year }} {{ site.settings.site_name || 'Dev Portfolio' }}
          </div>
          <p class="mt-2 max-w-md text-[13px] leading-relaxed text-[var(--text-2)]">
            {{ site.settings.site_footer || 'Built with Vue 3 + Hono on Cloudflare Workers' }}
          </p>
        </div>
        <nav class="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-[var(--muted)]" :aria-label="t('页脚导航')">
          <a v-if="site.settings.social_github" :href="site.settings.social_github" target="_blank" rel="noopener" class="transition-colors hover:text-[var(--text)]">GitHub</a>
          <a v-if="site.settings.social_email" :href="`mailto:${site.settings.social_email}`" class="transition-colors hover:text-[var(--text)]">Email</a>
          <a href="/rss.xml" target="_blank" rel="noopener" class="transition-colors hover:text-[var(--text)]">RSS</a>
          <a href="/sitemap.xml" target="_blank" rel="noopener" class="transition-colors hover:text-[var(--text)]">Sitemap</a>
          <RouterLink to="/login" class="transition-colors hover:text-[var(--text)]">{{ t('后台登录') }}</RouterLink>
        </nav>
      </div>
    </div>
  </footer>
</template>
