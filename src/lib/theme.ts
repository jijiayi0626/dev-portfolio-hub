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

let switchingTimer = 0

function withInstantSwitch(fn: () => void) {
  if (typeof document === 'undefined') return fn()
  const root = document.documentElement
  root.classList.add('theme-switching')
  fn()
  // 保持到主题切换完成一次绘制后再恢复过渡
  window.clearTimeout(switchingTimer)
  switchingTimer = window.setTimeout(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')))
  }, 32)
}

export function apply() {
  const next = compute()
  if (resolved.value === next && document.documentElement.getAttribute('data-theme') === next) return
  withInstantSwitch(() => {
    resolved.value = next
    document.documentElement.setAttribute('data-theme', next)
    document.documentElement.style.colorScheme = next
  })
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
