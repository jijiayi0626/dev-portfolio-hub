<script setup lang="ts">
import { Compass } from 'lucide-vue-next'
</script>

<template>
  <div class="mx-auto flex max-w-lg flex-col items-center px-4 py-28 text-center">
    <div class="mono text-[72px] font-bold leading-none text-[var(--border-strong)]">404</div>
    <Compass :size="24" class="mt-4 text-[var(--accent)]" />
    <h1 class="mt-3 text-[18px] font-semibold">这个页面不在地图上</h1>
    <p class="mt-2 text-[13px] text-[var(--muted)]">链接可能已经失效，或者地址打错了。</p>
    <RouterLink to="/" class="btn btn-primary mt-6">回到首页</RouterLink>
  </div>
</template>
