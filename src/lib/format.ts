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

/** 给没有封面的项目生成稳定的渐变底色 */
export function gradientFor(seed: string) {
  const palettes = [
    ['#0f766e', '#0e7490'],
    ['#4338ca', '#0e7490'],
    ['#7c3aed', '#2563eb'],
    ['#0e7490', '#0f766e'],
    ['#b45309', '#9a3412'],
    ['#1d4ed8', '#0f766e'],
    ['#4d7c0f', '#0f766e'],
    ['#831843', '#4c1d95'],
  ]
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  const [a, b] = palettes[hash % palettes.length]
  return `linear-gradient(135deg, ${a}, ${b})`
}
