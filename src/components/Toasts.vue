<script setup lang="ts">
import { toasts } from '../lib/toast'
</script>

<template>
  <div class="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2">
    <TransitionGroup name="fade">
      <div
        v-for="t in toasts"
        :key="t.id"
        class="card pointer-events-auto flex items-start gap-2 px-3.5 py-2.5 text-[13px] shadow-2xl"
        :style="{
          borderColor:
            t.type === 'error'
              ? 'color-mix(in srgb, var(--danger) 45%, transparent)'
              : t.type === 'success'
                ? 'color-mix(in srgb, var(--ok) 45%, transparent)'
                : 'var(--border-strong)',
        }"
      >
        <span
          class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
          :style="{ background: t.type === 'error' ? 'var(--danger)' : t.type === 'success' ? 'var(--ok)' : 'var(--accent)' }"
        />
        <span class="leading-relaxed">{{ t.message }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>
