import { reactive } from 'vue'

export type ToastType = 'info' | 'success' | 'error'

export interface ToastItem {
  id: number
  message: string
  type: ToastType
}

export const toasts = reactive<ToastItem[]>([])
let seq = 0

export function toast(message: string, type: ToastType = 'info') {
  const id = ++seq
  toasts.push({ id, message, type })
  setTimeout(() => {
    const idx = toasts.findIndex((t) => t.id === id)
    if (idx > -1) toasts.splice(idx, 1)
  }, 3400)
}

export function toastError(e: any, fallback = '操作失败') {
  toast(e?.message || fallback, 'error')
}
