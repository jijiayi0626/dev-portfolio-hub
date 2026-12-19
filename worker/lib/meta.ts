/** 项目分类与来源的共享定义（前后台、公开接口复用同一套 key） */

export const CATEGORIES = [
  { value: 'app', label: '应用与工具' },
  { value: 'infra', label: '云与基础设施' },
  { value: 'media', label: '影音与内容' },
  { value: 'ai', label: 'AI 与自动化' },
  { value: 'site', label: '站点与博客' },
  { value: 'lab', label: '实验与学习' },
] as const

export const CATEGORY_VALUES = CATEGORIES.map((c) => c.value) as readonly string[]

export function categoryLabel(v?: string | null): string {
  return CATEGORIES.find((c) => c.value === v)?.label || '未分类'
}

/** 有上游仓库地址即视为 Fork 二开 */
export function isFork(upstreamRepo?: string | null): boolean {
  return !!String(upstreamRepo || '').trim()
}

/** 从上游仓库 URL 解析出 owner/repo 显示名 */
export function upstreamFullName(url?: string | null): string {
  const m = /github\.com\/([^/]+)\/([^/?#]+)/i.exec(String(url || ''))
  if (!m) return String(url || '').replace(/^https?:\/\//, '')
  return `${m[1]}/${m[2].replace(/\.git$/, '')}`
}
