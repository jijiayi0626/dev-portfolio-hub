import { lang, t } from './i18n'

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
  const zh = STATUS_LABELS[s]
  return zh ? t(zh) : s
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
  const en = lang.value === 'en'
  if (mins < 1) return en ? 'just now' : '刚刚'
  if (mins < 60) return en ? `${mins}m ago` : `${mins} 分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return en ? `${hours}h ago` : `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days < 30) return en ? `${days}d ago` : `${days} 天前`
  const months = Math.floor(days / 30)
  if (months < 12) return en ? `${months}mo ago` : `${months} 个月前`
  return en ? `${Math.floor(days / 365)}y ago` : `${Math.floor(days / 365)} 年前`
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

/** 项目分类（与 worker/lib/meta.ts 保持一致） */
export const CATEGORY_OPTIONS = [
  { value: 'app', label: '应用与工具' },
  { value: 'infra', label: '云与基础设施' },
  { value: 'media', label: '影音与内容' },
  { value: 'ai', label: 'AI 与自动化' },
  { value: 'site', label: '站点与博客' },
  { value: 'lab', label: '实验与学习' },
]

export function categoryLabel(v?: string | null) {
  const zh = CATEGORY_OPTIONS.find((c) => c.value === v)?.label || ''
  return zh ? t(zh) : ''
}

/** 填写了上游仓库地址即为 Fork 二开项目 */
export function isForkProject(p: any) {
  return !!String(p?.upstream_repo || '').trim()
}

/** 从上游仓库地址取 owner/repo */
export function upstreamName(url?: string | null) {
  const m = /github\.com\/([^/]+)\/([^/?#]+)/i.exec(String(url || ''))
  if (!m) return String(url || '').replace(/^https?:\/\//, '')
  return `${m[1]}/${m[2].replace(/\.git$/, '')}`
}
