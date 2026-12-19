import { ref } from 'vue'

const STORAGE_KEY = 'dph_theme'
const theme = ref<'dark' | 'light'>('dark')

export function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'light' || saved === 'dark') theme.value = saved
  else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) theme.value = 'light'
  apply()
}

export function apply() {
  document.documentElement.setAttribute('data-theme', theme.value)
}

export function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
  localStorage.setItem(STORAGE_KEY, theme.value)
  apply()
}

export function useTheme() {
  return { theme, toggleTheme }
}
