<script setup lang="ts">
import { Compass } from 'lucide-vue-next'
import { useI18n } from '../lib/i18n'
const { t } = useI18n()
</script>

<template>
  <div class="mx-auto flex max-w-lg flex-col items-center px-4 py-28 text-center">
    <div class="mono text-[11px] uppercase tracking-[0.16em] text-[var(--accent)]">Error 404</div>
    <div class="display mt-3 text-[96px] leading-none sm:text-[120px]">404</div>
    <Compass :size="22" class="mt-6 text-[var(--muted)]" />
    <h1 class="mt-3 text-[18px] font-semibold tracking-tight">{{ t('这个页面不在地图上') }}</h1>
    <p class="mt-2 text-[13px] text-[var(--muted)]">{{ t('链接可能已经失效，或者地址打错了。') }}</p>
    <RouterLink to="/" class="btn btn-primary mt-6">{{ t('回到首页') }}</RouterLink>
  </div>
</template>
