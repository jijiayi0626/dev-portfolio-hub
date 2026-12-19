export const STATUS_LABELS: Record<string, string> = {
  active: '活跃开发',
  maintaining: '维护中',
  archived: '已归档',
  experiment: '实验性',
}

export const STATUS_OPTIONS = [
  { value: 'active', label: '活跃开发' },
  { value: 'maintaining', label: '维护中' },
  { value: 'archived', label: '已归档' },
  { value: 'experiment', label: '实验性' },
]

export function statusLabel(s: string) {
  return STATUS_LABELS[s] || s
}

export function formatDate(input?: string | null) {
  if (!input) return '—'
  const d = new Date(input.includes('T') ? input : input.replace(' ', 'T') + 'Z')
  if (isNaN(d.getTime())) return input
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function relativeTime(input?: string | null) {
  if (!input) return '—'
  const d = new Date(input.includes('T') ? input : input.replace(' ', 'T') + 'Z')
  if (isNaN(d.getTime())) return input
  const diff = Date.now() - d.getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return `${mins} 分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} 天前`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months} 个月前`
  return `${Math.floor(days / 365)} 年前`
}

export function compactNumber(n: number | undefined | null) {
  const v = Number(n || 0)
  if (v >= 10000) return `${(v / 1000).toFixed(v >= 100000 ? 0 : 1)}k`
  return String(v)
}

/** 给没有封面的项目一块稳定的中性底纹（不使用彩色渐变，保持编辑排版风） */
export function gradientFor(_seed: string) {
  return 'repeating-linear-gradient(135deg, var(--surface-2) 0 14px, color-mix(in srgb, var(--surface-2) 78%, var(--border)) 14px 15px)'
}

export function formatBytes(n?: number | null) {
  const v = Number(n || 0)
  if (v < 1024) return `${v} B`
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`
  if (v < 1024 * 1024 * 1024) return `${(v / 1024 / 1024).toFixed(1)} MB`
  return `${(v / 1024 / 1024 / 1024).toFixed(2)} GB`
}
