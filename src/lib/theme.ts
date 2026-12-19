import { ref } from 'vue'

const STORAGE_KEY = 'dph_theme'

export type ThemeMode = 'light' | 'dark' | 'system'

const mode = ref<ThemeMode>('system')
const resolved = ref<'light' | 'dark'>('dark')

const mq =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null

function compute(): 'light' | 'dark' {
  if (mode.value === 'system') return mq?.matches ? 'dark' : 'light'
  return mode.value
}

export function apply() {
  resolved.value = compute()
  document.documentElement.setAttribute('data-theme', resolved.value)
  document.documentElement.style.colorScheme = resolved.value
}

export function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEY)
  mode.value = saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
  apply()
  mq?.addEventListener?.('change', () => {
    if (mode.value === 'system') apply()
  })
}

export function setTheme(m: ThemeMode) {
  mode.value = m
  localStorage.setItem(STORAGE_KEY, m)
  apply()
}

export function toggleTheme() {
  setTheme(resolved.value === 'dark' ? 'light' : 'dark')
}

export function useTheme() {
  return { mode, theme: resolved, setTheme, toggleTheme }
}
