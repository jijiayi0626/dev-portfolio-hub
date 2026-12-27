<script setup lang="ts">
import { onMounted } from 'vue'
import { Github, Mail, ArrowUpRight } from 'lucide-vue-next'
import { useSiteStore } from '../stores/site'
import { useI18n } from '../lib/i18n'

const site = useSiteStore()
const { t } = useI18n()

const pillars = [
  {
    no: '01',
    title: 'Vue 3 + Vite',
    body: 'Vue 3 + Vite',
  },
  {
    no: '02',
    title: 'Cloudflare Workers',
    body: 'Cloudflare Workers',
  },
  {
    no: '03',
    title: 'D1 · R2 · KV',
    body: 'D1 · R2 · KV',
  },
]

onMounted(() => site.load())
</script>

<template>
  <div class="mx-auto max-w-4xl px-4 pt-12 sm:px-6 sm:pt-16">
    <div class="mono flex items-center justify-between border-b border-[var(--border)] pb-3 text-[11px] uppercase tracking-[0.16em] text-[var(--muted)]">
      <span class="text-[var(--accent)]">{{ t('关于') }}</span>
      <span>{{ site.settings.site_name || 'Dev Portfolio' }}</span>
    </div>

    <h1 class="display mt-8 max-w-2xl text-[36px] sm:text-[52px]">{{ t('关于这个站') }}</h1>
    <p class="mt-5 max-w-2xl text-[15px] leading-[1.9] text-[var(--text-2)]">{{ site.settings.site_bio }}</p>

    <!-- 三条原则：编号 + 细线，不用三张浮卡 -->
    <section class="mt-14 border-t border-[var(--border)]">
      <div v-for="p in pillars" :key="p.no" class="grid gap-2 border-b border-[var(--border)] py-6 sm:grid-cols-[64px_200px_1fr] sm:gap-6">
        <span class="mono text-[12px] text-[var(--accent)]">{{ p.no }}</span>
        <h2 class="text-[15px] font-semibold tracking-tight">{{ p.title }}</h2>
        <p class="text-[13.5px] leading-[1.8] text-[var(--muted)]">{{ t(p.body) }}</p>
      </div>
    </section>

    <!-- 联系行 -->
    <section class="mt-14 flex flex-col gap-6 border border-[var(--border)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
      <div>
        <div class="eyebrow">Contact</div>
        <h2 class="mt-2 text-[18px] font-semibold tracking-tight">{{ site.settings.site_name }}</h2>
        <p class="mt-1 text-[13px] text-[var(--muted)]">{{ site.settings.site_tagline }}</p>
      </div>
      <div class="flex flex-wrap gap-2.5">
        <a v-if="site.settings.social_github" :href="site.settings.social_github" target="_blank" rel="noopener" class="btn btn-primary">
          <Github :size="14" /> GitHub <ArrowUpRight :size="13" />
        </a>
        <a v-if="site.settings.social_email" :href="`mailto:${site.settings.social_email}`" class="btn">
          <Mail :size="14" /> {{ t('邮箱') }}
        </a>
      </div>
    </section>

    <p class="mono mt-10 text-center text-[11px] uppercase tracking-[0.1em] text-[var(--muted)]">
      {{ t('本站开源 · 部署在自己的 Cloudflare Workers 上 · 数据可在后台实时编辑') }}
    </p>
  </div>
</template>
