import { ref } from 'vue'

const STORAGE_KEY = 'dph_theme'

export type ThemeMode = 'light' | 'dark' | 'system'

export interface ThemeOrigin {
  x: number
  y: number
}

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

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** 从点击位置（按钮中心）取视口坐标；点在 SVG 图标里时沿 parentElement 找可量测的祖先 */
function rectOf(node: any): DOMRect | null {
  let el: any = node
  for (let i = 0; el && i < 6; i++) {
    if (typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect()
      if (r.width || r.height) return r
    }
    el = el.parentElement
  }
  return null
}

/** 从点击位置（按钮中心）取视口坐标；拿不到返回 null */
export function originFromEvent(e: Event | MouseEvent | null | undefined): ThemeOrigin | null {
  if (!e) return null
  const target = (e as MouseEvent).currentTarget || (e as any).target
  const r = rectOf(target)
  if (r) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  const ev = e as MouseEvent
  if (typeof ev.clientX === 'number' && typeof ev.clientY === 'number' && (ev.clientX || ev.clientY)) return { x: ev.clientX, y: ev.clientY }
  return null
}

interface ViewTransitionLike {
  finished: Promise<void>
  ready: Promise<void>
  updateCallbackDone: Promise<void>
}

/**
 * 带 View Transition 的主题切换：新主题从触发点（按钮）向四周圆形扩散揭示。
 * 不支持 View Transition / 用户开启「减少动态效果」/ 没有触发点时，瞬时切换（不带动画）。
 */
export function apply(origin?: ThemeOrigin | null) {
  const next = compute()
  if (resolved.value === next && document.documentElement.getAttribute('data-theme') === next) return

  const commit = () => {
    withInstantSwitch(() => {
      resolved.value = next
      document.documentElement.setAttribute('data-theme', next)
      document.documentElement.style.colorScheme = next
    })
  }

  const startViewTransition = (document as any).startViewTransition as
    | ((cb: () => void) => ViewTransitionLike)
    | undefined

  if (!startViewTransition || prefersReducedMotion() || !origin) {
    commit()
    return
  }

  const vw = window.innerWidth
  const vh = window.innerHeight
  const cx = Math.min(Math.max(origin.x, 0), vw)
  const cy = Math.min(Math.max(origin.y, 0), vh)
  // 到最远角的距离，保证扩散圆能覆盖整个视口
  const radius = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy))

  try {
    const vt = startViewTransition(() => {
      commit()
    })
    // 新快照生成后再挂动画；new 视图铺在 old 之上，用 clipPath 圆形外扩做「揭示」
    vt.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${radius}px at ${cx}px ${cy}px)`] },
          {
            duration: 420,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        )
      })
      .catch(() => {})
    vt.finished.catch(() => {})
  } catch {
    commit()
  }
}

export function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEY)
  mode.value = saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system'
  apply()
  mq?.addEventListener?.('change', () => {
    if (mode.value === 'system') apply()
  })
}

export function setTheme(m: ThemeMode, origin?: ThemeOrigin | null) {
  mode.value = m
  localStorage.setItem(STORAGE_KEY, m)
  apply(origin)
}

export function toggleTheme(origin?: ThemeOrigin | null) {
  setTheme(resolved.value === 'dark' ? 'light' : 'dark', origin)
}

export function useTheme() {
  return { mode, theme: resolved, setTheme, toggleTheme }
}
