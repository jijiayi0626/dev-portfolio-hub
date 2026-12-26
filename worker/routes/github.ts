import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { gh, ghGraphQL } from '../lib/github'
import { audit, dbAll, dbFirst, dbRun } from '../lib/db'

const github = new Hono<AppEnv>()

function mapRepo(r: any) {
  return {
    id: r.id,
    name: r.name,
    full_name: r.full_name,
    description: r.description || '',
    html_url: r.html_url,
    homepage: r.homepage || '',
    language: r.language || '',
    stars: r.stargazers_count ?? 0,
    forks: r.forks_count ?? 0,
    open_issues: r.open_issues_count ?? 0,
    private: !!r.private,
    fork: !!r.fork,
    archived: !!r.archived,
    pushed_at: r.pushed_at,
    updated_at: r.updated_at,
    topics: r.topics || [],
    default_branch: r.default_branch,
    license: r.license?.spdx_id || '',
  }
}

async function getRepos(c: any, refresh = false): Promise<any[]> {
  const cacheKey = `gh:repos:${c.env.GITHUB_LOGIN}`
  if (!refresh) {
    const cached = await c.env.KV.get(cacheKey)
    if (cached) {
      try {
        return JSON.parse(cached)
      } catch {
        /* ignore */
      }
    }
  }
  const raw = await gh(c.env, `/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member`)
  const list = (raw || []).map(mapRepo)
  await c.env.KV.put(cacheKey, JSON.stringify(list), { expirationTtl: 300 })
  return list
}

github.get('/overview', async (c) => {
  const [user, rate, repos] = await Promise.all([
    gh(c.env, '/user'),
    gh(c.env, '/rate_limit').catch(() => null),
    getRepos(c).catch(() => []),
  ])
  const languages: Record<string, number> = {}
  for (const r of repos) {
    if (r.language) languages[r.language] = (languages[r.language] || 0) + 1
  }
  return c.json({
    code: 0,
    data: {
      user: {
        login: user.login,
        name: user.name || user.login,
        avatar_url: user.avatar_url,
        bio: user.bio || '',
        followers: user.followers,
        following: user.following,
        public_repos: user.public_repos,
        html_url: user.html_url,
        created_at: user.created_at,
      },
      rate: rate?.resources?.core
        ? { remaining: rate.resources.core.remaining, limit: rate.resources.core.limit, reset: rate.resources.core.reset }
        : null,
      stats: {
        repos: repos.length,
        publicRepos: repos.filter((r) => !r.private).length,
        privateRepos: repos.filter((r) => r.private).length,
        stars: repos.reduce((s, r) => s + (r.stars || 0), 0),
        forks: repos.reduce((s, r) => s + (r.forks || 0), 0),
        forksCount: repos.filter((r) => r.fork).length,
      },
      languages: Object.entries(languages)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
    },
  })
})

github.get('/repos', async (c) => {
  const refresh = c.req.query('refresh') === '1'
  const q = (c.req.query('q') || '').toLowerCase()
  let list = await getRepos(c, refresh)
  if (q) list = list.filter((r: any) => `${r.name} ${r.description} ${r.language}`.toLowerCase().includes(q))
  return c.json({ code: 0, data: { list } })
})

/**
 * 贡献数据：一次 GraphQL 拿回热力图 + 我提交过的 PR/Issue（含外部项目），
 * 再用 commitContributionsByRepository 补上外部仓库的贡献构成。
 */
github.get('/contributions', async (c) => {
  const login = c.env.GITHUB_LOGIN
  const year = Number(c.req.query('year')) || new Date().getFullYear()
  const cacheKey = `gh:contrib:${login}:${year}`
  const cached = await c.env.KV.get(cacheKey)
  if (cached) {
    try {
      return c.json({ code: 0, data: JSON.parse(cached) })
    } catch {
      /* ignore */
    }
  }

  const from = `${year}-01-01T00:00:00Z`
  const now = new Date()
  const to = year === now.getFullYear() ? now.toISOString() : `${year}-12-31T23:59:59Z`

  const query = `query($login:String!, $from:DateTime!, $to:DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        contributionYears
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalPullRequestReviewContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
        commitContributionsByRepository(maxRepositories: 100) {
          repository {
            nameWithOwner url description stargazerCount forkCount isPrivate isArchived
            primaryLanguage { name } owner { login avatarUrl }
          }
          contributions { totalCount }
        }
        pullRequestContributionsByRepository(maxRepositories: 100) {
          repository {
            nameWithOwner url description stargazerCount forkCount isPrivate isArchived
            primaryLanguage { name } owner { login avatarUrl }
          }
          contributions(first: 50) {
            totalCount
            nodes {
              pullRequest { title url number state createdAt mergedAt additions deletions }
            }
          }
        }
        issueContributionsByRepository(maxRepositories: 100) {
          repository {
            nameWithOwner url description stargazerCount forkCount isPrivate isArchived
            primaryLanguage { name } owner { login avatarUrl }
          }
          contributions(first: 50) {
            totalCount
            nodes {
              issue { title url number state createdAt }
            }
          }
        }
      }
    }
  }`

  let data: any
  try {
    data = await ghGraphQL(c.env, query, { login, from, to })
  } catch (e: any) {
    return c.json({ code: 502, message: `GitHub GraphQL: ${e.message}` }, 502)
  }
  const col = data?.user?.contributionsCollection
  if (!col) return c.json({ code: 404, message: '找不到该 GitHub 用户' }, 404)

  const reposMap: Record<string, any> = {}
  const upsertRepo = (repo: any, field: 'commits' | 'prs' | 'issues', count = 1) => {
    if (!repo?.nameWithOwner) return
    const key = repo.nameWithOwner
    if (!reposMap[key]) {
      reposMap[key] = {
        nameWithOwner: key,
        url: repo.url,
        description: repo.description || '',
        stars: repo.stargazerCount ?? 0,
        forks: repo.forkCount ?? 0,
        language: repo.primaryLanguage?.name || '',
        isPrivate: !!repo.isPrivate,
        isArchived: !!repo.isArchived,
        owner: repo.owner?.login || key.split('/')[0],
        ownerAvatar: repo.owner?.avatarUrl || '',
        commits: 0,
        prs: 0,
        issues: 0,
        external: (repo.owner?.login || key.split('/')[0]).toLowerCase() !== login.toLowerCase(),
      }
    }
    reposMap[key][field] += count
    return reposMap[key]
  }

  for (const item of col.commitContributionsByRepository || []) {
    upsertRepo(item.repository, 'commits', item.contributions?.totalCount || 0)
  }

  const prs: any[] = []
  for (const item of col.pullRequestContributionsByRepository || []) {
    const repo = item.repository
    upsertRepo(repo, 'prs', item.contributions?.totalCount || 0)
    for (const node of item.contributions?.nodes || []) {
      const pr = node.pullRequest
      if (!pr) continue
      prs.push({
        repo: repo?.nameWithOwner,
        repoUrl: repo?.url,
        number: pr.number,
        title: pr.title,
        url: pr.url,
        state: pr.state,
        createdAt: pr.createdAt,
        mergedAt: pr.mergedAt,
        additions: pr.additions,
        deletions: pr.deletions,
        external: (repo?.owner?.login || '').toLowerCase() !== login.toLowerCase(),
      })
    }
  }

  const issues: any[] = []
  for (const item of col.issueContributionsByRepository || []) {
    const repo = item.repository
    upsertRepo(repo, 'issues', item.contributions?.totalCount || 0)
    for (const node of item.contributions?.nodes || []) {
      const issue = node.issue
      if (!issue) continue
      issues.push({
        repo: repo?.nameWithOwner,
        repoUrl: repo?.url,
        number: issue.number,
        title: issue.title,
        url: issue.url,
        state: issue.state,
        createdAt: issue.createdAt,
        external: (repo?.owner?.login || '').toLowerCase() !== login.toLowerCase(),
      })
    }
  }

  const days: { date: string; count: number }[] = []
  for (const week of col.contributionCalendar?.weeks || []) {
    for (const d of week.contributionDays || []) {
      days.push({ date: d.date, count: d.contributionCount })
    }
  }

  const mergedCount = prs.filter((p) => p.mergedAt).length
  const externalRepos = Object.values(reposMap)
    .filter((r: any) => r.external)
    .sort((a: any, b: any) => b.commits + b.prs * 3 + b.issues - (a.commits + a.prs * 3 + a.issues))

  const result = {
    login,
    year,
    years: col.contributionYears || [year],
    totals: {
      contributions: col.contributionCalendar?.totalContributions || 0,
      commits: col.totalCommitContributions || 0,
      prs: col.totalPullRequestContributions || 0,
      issues: col.totalIssueContributions || 0,
      reviews: col.totalPullRequestReviewContributions || 0,
      restricted: col.restrictedContributionsCount || 0,
    },
    calendar: { days, total: col.contributionCalendar?.totalContributions || 0 },
    repos: Object.values(reposMap).sort(
      (a: any, b: any) => b.commits + b.prs * 3 + b.issues - (a.commits + a.prs * 3 + a.issues),
    ),
    externalRepos,
    prs: prs.slice(0, 50),
    issues: issues.slice(0, 50),
    mergedCount,
  }

  await c.env.KV.put(cacheKey, JSON.stringify(result), { expirationTtl: 600 })
  return c.json({ code: 0, data: result })
})

/** 看某个外部仓库里我提过的 PR / Issue（用于贡献项目详情） */
github.get('/contributions/:owner/:repo/activity', async (c) => {
  const { owner, repo } = c.req.param()
  const login = c.env.GITHUB_LOGIN
  const cacheKey = `gh:activity:${login}:${owner}/${repo}`
  const cached = await c.env.KV.get(cacheKey)
  if (cached) {
    try {
      return c.json({ code: 0, data: JSON.parse(cached) })
    } catch {
      /* ignore */
    }
  }
  const q = (type: string) => encodeURIComponent(`author:${login} repo:${owner}/${repo} type:${type}`)
  const [prRaw, issueRaw, repoInfo] = await Promise.all([
    gh(c.env, `/search/issues?q=${q('pr')}&per_page=50&sort=created&order=desc`).catch(() => ({ items: [] })),
    gh(c.env, `/search/issues?q=${q('issue')}&per_page=50&sort=created&order=desc`).catch(() => ({ items: [] })),
    gh(c.env, `/repos/${owner}/${repo}`).catch(() => null),
  ])
  const mapItem = (it: any) => ({
    number: it.number,
    title: it.title,
    url: it.html_url,
    state: it.state,
    createdAt: it.created_at,
    closedAt: it.closed_at,
    mergedAt: it.pull_request?.merged_at || null,
    comments: it.comments,
    isPr: !!it.pull_request,
  })
  const result = {
    repo: repoInfo
      ? {
          nameWithOwner: repoInfo.full_name,
          description: repoInfo.description || '',
          url: repoInfo.html_url,
          stars: repoInfo.stargazers_count,
          forks: repoInfo.forks_count,
          language: repoInfo.language || '',
          openIssues: repoInfo.open_issues_count,
          license: repoInfo.license?.spdx_id || '',
          archived: repoInfo.archived,
          homepage: repoInfo.homepage || '',
          pushedAt: repoInfo.pushed_at,
          defaultBranch: repoInfo.default_branch,
          topics: repoInfo.topics || [],
          watchers: repoInfo.subscribers_count,
        }
      : null,
    prs: (prRaw.items || []).map(mapItem),
    issues: (issueRaw.items || []).map(mapItem),
  }
  await c.env.KV.put(cacheKey, JSON.stringify(result), { expirationTtl: 600 })
  return c.json({ code: 0, data: result })
})

github.get('/orgs', async (c) => {
  const orgs = await gh(c.env, '/user/orgs?per_page=50')
  const list = []
  for (const org of orgs || []) {
    const members = await gh(c.env, `/orgs/${org.login}/members?per_page=100`).catch(() => [])
    list.push({
      login: org.login,
      avatar_url: org.avatar_url,
      description: org.description || '',
      html_url: org.html_url,
      members: (members || []).map((m: any) => ({
        login: m.login,
        avatar_url: m.avatar_url,
        html_url: m.html_url,
      })),
    })
  }
  return c.json({ code: 0, data: { list } })
})

function repoBaseSlug(name: string): string {
  return (name || 'repo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'repo'
}

/** 把仓库写进 projects 表；已存在（按 repo_url 判断）则跳过 */
async function importRepoAsProject(
  env: any,
  repo: any,
  sortOrder = 0,
): Promise<{ created: boolean; id: number; slug: string }> {
  const existing = await dbFirst<any>(env, 'SELECT id, slug FROM projects WHERE repo_url = ?', [repo.html_url || ''])
  if (existing) return { created: false, id: existing.id, slug: existing.slug }

  const baseSlug = repoBaseSlug(repo.name)
  let slug = baseSlug
  let n = 2
  for (;;) {
    const taken = await dbFirst<any>(env, 'SELECT id FROM projects WHERE slug = ?', [slug])
    if (!taken) break
    slug = `${baseSlug}-${n++}`
  }
  const upstreamRepo = repo.fork && repo.parent?.html_url ? String(repo.parent.html_url) : ''
  const res = await dbRun(
    env,
    `INSERT INTO projects (slug, name, summary, description, demo_url, repo_url, tech_stack, status, visibility, sort_order, stars, language, upstream_repo, last_synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    [
      slug,
      repo.name,
      repo.description || '',
      repo.description ? `${repo.description}\n` : '',
      repo.homepage || '',
      repo.html_url,
      JSON.stringify(repo.language ? [repo.language] : []),
      repo.archived ? 'archived' : 'active',
      repo.private ? 'private' : 'public',
      sortOrder,
      repo.stargazers_count || 0,
      repo.language || '',
      upstreamRepo,
    ],
  )
  return { created: true, id: res.meta?.last_row_id as number, slug }
}

/** 把一个 GitHub 仓库导入为项目条目 */
github.post('/import', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const fullName = String(body.full_name || '').trim()
  if (!fullName || !fullName.includes('/')) return c.json({ code: 400, message: '缺少 full_name' }, 400)
  const repo = await gh(c.env, `/repos/${fullName}`)
  const result = await importRepoAsProject(c.env, repo)
  const user = c.get('user') as any
  if (result.created) {
    await audit(c.env, user?.name || 'admin', 'project.import', 'project', result.id, { full_name: fullName })
  }
  return c.json({ code: 0, data: { id: result.id, slug: result.slug, created: result.created } })
})

/** 把名下所有仓库批量导入为项目（按 repo_url 去重，排序号顺延到现有项目之后） */
github.post('/import-all', async (c) => {
  const all: any[] = []
  for (let page = 1; page <= 3; page++) {
    const batch = await gh(
      c.env,
      `/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`,
    )
    if (!Array.isArray(batch) || !batch.length) break
    all.push(...batch)
    if (batch.length < 100) break
  }

  let maxSort = Number((await dbFirst<any>(c.env, 'SELECT COALESCE(MAX(sort_order), 0) AS m FROM projects'))?.m || 0)
  let created = 0
  let skipped = 0
  const items: { full_name: string; id: number; slug: string; created: boolean }[] = []
  for (const repo of all) {
    const r = await importRepoAsProject(c.env, repo, maxSort + 10)
    if (r.created) {
      created++
      maxSort += 10
    } else {
      skipped++
    }
    items.push({ full_name: repo.full_name, id: r.id, slug: r.slug, created: r.created })
  }

  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'project.importAll', 'project', 'all', { total: all.length, created, skipped })
  return c.json({ code: 0, data: { total: all.length, created, skipped, items } })
})

/** 去掉 release 标题里重复的版本号前缀，比如 "v1.5.1 · 主色调整" → "主色调整" */
function cleanReleaseTitle(name: string, version: string): string {
  const raw = String(name || '').trim()
  if (!raw) return ''
  const stripped = raw.startsWith(version) ? raw.slice(version.length) : raw
  return stripped.replace(/^[\s·•\-—:|]+/, '').trim()
}

const RELEASE_SYNC_LIMIT = 10

export async function syncReleasesForProject(env: any, project: { id: number; repo_url: string }) {
  const m = /github\.com\/([^/]+)\/([^/?#]+)/i.exec(project.repo_url || '')
  if (!m) return { inserted: 0, skipped: 0 }
  const full = `${m[1]}/${m[2].replace(/\.git$/, '')}`
  const releases = await gh(env, `/repos/${full}/releases?per_page=100`)
  if (!Array.isArray(releases)) return { inserted: 0, skipped: 0 }

  // 只取最近的正式版（跳过 draft / prerelease），最多 10 条，避免更新日志被 nightly / beta 刷屏
  const stable = releases
    .filter((rel: any) => rel && !rel.draft && !rel.prerelease)
    .slice(0, RELEASE_SYNC_LIMIT)
  let inserted = 0
  let skipped = 0
  for (const rel of stable) {
    const version = String(rel.tag_name || '').trim()
    if (!version) continue
    const exists = await dbFirst<any>(env, 'SELECT id FROM changelogs WHERE project_id = ? AND version = ?', [project.id, version])
    if (exists) {
      skipped++
      continue
    }
    const title = cleanReleaseTitle(rel.name, version) || String(rel.name || '').trim() || `发布 ${version}`
    const content = String(rel.body || '').trim()
    const releasedAt =
      String(rel.published_at || rel.created_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10)
    await dbRun(
      env,
      'INSERT INTO changelogs (project_id, version, title, content, released_at) VALUES (?, ?, ?, ?, ?)',
      [project.id, version, title, content, releasedAt],
    )
    inserted++
  }
  await dbRun(env, "UPDATE projects SET last_synced_at = datetime('now') WHERE id = ?", [project.id])
  return { inserted, skipped }
}

/** 把 GitHub Releases 同步为项目的更新日志（可指定一个项目，也可全部） */
github.post('/sync-releases', async (c) => {
  const body = await c.req.json<any>().catch(() => ({}))
  const projectId = Number(body.project_id || 0)
  const projects = projectId
    ? await dbAll<any>(c.env, 'SELECT id, slug, repo_url FROM projects WHERE id = ?', [projectId])
    : await dbAll<any>(c.env, "SELECT id, slug, repo_url FROM projects WHERE repo_url LIKE '%github.com/%'")

  let inserted = 0
  let skipped = 0
  let failed = 0
  const details: any[] = []
  for (const p of projects) {
    try {
      const r = await syncReleasesForProject(c.env, p)
      inserted += r.inserted
      skipped += r.skipped
      details.push({ slug: p.slug, ...r })
    } catch (e: any) {
      failed++
      details.push({ slug: p.slug, error: e?.message || '同步失败' })
    }
  }
  const user = c.get('user') as any
  await audit(c.env, user?.name || 'admin', 'project.syncReleases', 'project', projectId || 'all', {
    inserted,
    skipped,
    failed,
  })
  return c.json({ code: 0, data: { projects: projects.length, inserted, skipped, failed, details } })
})

export default github
