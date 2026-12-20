# Dev Portfolio Hub · 功能设计与改动说明

这份文档把 `docs/feature-design.md` 里的功能设计思路，与两轮迭代的代码改动（diff）合并到一起，按「为什么做 → 怎么设计 → 具体改了什么」的顺序整理，方便回顾、交接或写更新说明。

- 涵盖提交：`5e10a0b`（视觉体系、后台主题、命令面板与运维页）、`068ade7`（原创 / Fork 来源、分类、项目巡检、数据备份、更新动态页、主题切换修复）
- 基线：`208829d` → `068ade7`，共 **34 个文件，+3318 / −386**
- 文中代码片段均摘自实际 diff，省略了与说明无关的上下文

---

## 1. 背景与目标

两轮迭代针对的是四类具体问题：

| 问题 | 表现 | 处理方向 |
| --- | --- | --- |
| 页面灰蒙蒙、不够现代 | 暖灰黄底色 + 背景竖线，卡片与底几乎同色，边框过淡 | 换为中性高对比底色 + 浮层卡片 + 轻阴影，圆角从 4–6px 放宽到 6–12px |
| 后台缺少深浅色 | 只有前台导航能切主题，后台固定跟随 | 顶栏新增「外观」下拉（浅色 / 深色 / 跟随系统），设置页同步提供三张选择卡 |
| 深浅色切换卡顿 | 切换瞬间整页带过渡的按钮、卡片、毛玻璃同时重绘 | 切换时屏蔽全部 transition / animation / backdrop-filter，整页只重绘一次 |
| 来源与内容维护不清晰 | 访客分不清哪些是原创、哪些是 Fork 二开；后台缺批量操作、媒体库、更新日志、巡检等维护入口 | 引入 `upstream_repo` 与 `category` 字段，前台展示来源与筛选，后台补齐内容维护闭环 |

设计约束始终是同一条：**沿用既有的编辑排版风格，不引入新的视觉语言**。具体到实现上就是「只用既有 CSS 令牌、圆角保持 6–12px 三档、层次靠底色差和 1px 细线而非渐变发光」。

---

## 2. 设计思路

### 2.1 视觉系统：从「编辑排版风」到「中性高对比」

第一轮改版确立了编辑排版风（暖中性底、朱红单选强调色、微圆角、细线分隔），方向是对的，但实际观感偏灰：亮色底 `#f4f2ec` 与卡片 `#fbfaf7` 明度太近，背景竖向栏线在大屏上像脏线，卡片没有阴影，导致页面「糊」在一起。

第二轮把令牌换成**干净的浅灰底 + 纯白卡片**、**近黑底 + 抬高卡片**，并用阴影与底色差分层：

| 令牌 | 深色（`[data-theme="dark"]` / `:root`） | 浅色（`[data-theme="light"]`） | 用途 |
| --- | --- | --- | --- |
| `--bg` | `#0b0c0f` | `#f5f6f8` | 页面底色 |
| `--bg-soft` | `#101216` | `#ffffff` | 次级底色 |
| `--surface` | `#15171c` | `#ffffff` | 卡片 / 浮层 |
| `--surface-2` | `#1d2026` | `#f1f3f6` | 卡片内嵌区、表头、输入框底 |
| `--surface-3` | `#272b33` | `#e6e9ef` | 悬停 / 选中底色 |
| `--border` / `--border-strong` | 白 8.5% / 19% | 深蓝灰 9% / 20% | 1px 分隔线与控件描边 |
| `--text` / `--text-2` / `--muted` | `#f7f8fa` / `#ccd1d9` / `#8f96a3` | `#0e1218` / `#3a4250` / `#667085` | 正文三级文字 |
| `--accent` / `--accent-hover` / `--accent-soft` | `#ff6a3d` / `#ff815b` / 13% 透明 | `#e24b1d` / `#c63f15` / 9% 透明 | 唯一强调色（朱红） |
| `--shadow-sm` / `--shadow-md` | 黑色低透明阴影 | 蓝灰低透明阴影 | 卡片静置 / 悬停与浮层 |
| `--focus-ring` | 朱红 26% 3px 光圈 | 朱红 17% 3px 光圈 | 键盘焦点 |

配套的三条规则：

1. **圆角分三层**：卡片 / 封面 12px，按钮 / 输入框 / 下拉 / 分段容器 8px，标签与徽章 6px；不再用大圆角套小卡片，也不用 `rounded-full` 做容器。
2. **背景只留一处极淡光晕**：`radial-gradient` 在页面顶部 150px 外衰减，去掉原先贯穿全屏的竖向栏线。
3. **语义色只出现在状态点、得分条与提示上**：`--ok / --warn / --danger / --info / --purple` 各司其职；Fork 徽章、分类标签、统计条都用中性色，避免页面出现第二种「主题色」。

### 2.2 主题：三态模型与无闪烁、无卡顿切换

主题管理从「bool 二态」改为 `light | dark | system` 三态，存储键仍是 `localStorage.dph_theme`：

- 计算解析值：`system` 时读取 `prefers-color-scheme: dark`，并监听系统变化实时更新。
- 首屏不闪：`index.html` 在 `<head>` 里放一段同步脚本，在 Vue 挂载前先把 `data-theme` 写到 `<html>`，避免浅色用户看到一帧深色。
- 切换不卡：`apply()` 只作用于 `<html>` 属性；切换期间给 `<html>` 加 `.theme-switching`，用 `!important` 屏蔽所有元素的过渡、动画与毛玻璃滤镜，等两次 `requestAnimationFrame` 完成重绘后再移除。
- 幂等：主题没有变化时直接返回，避免系统主题事件重复触发重绘。

实测在 1440×900 与 390×844 两种视口下连续切换 4 次，每次两帧耗时约 22–39ms，无 `longtask`。

### 2.3 原创 / Fork 的判定模型：单一真源

站内 30 个项目里有 10 个是 fork 别人的开源项目后二次开发的。如果不在前台区分，访客会误以为全部是从零写的，既不够诚实，也看不出「在原项目上改了什么」的价值。

模型只加一个字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `upstream_repo` | `TEXT DEFAULT ''` | 上游仓库 URL；**留空即原创**，非空即 Fork |
| `category` | `TEXT DEFAULT ''` | 项目分类 key，可留空 |

**不额外存 `is_fork` 布尔值**：判定规则是「`upstream_repo` 是否非空」，避免两个字段不同步。前后台共用同一判定函数（`isForkProject` / `isFork`），从 URL 中解析 `owner/repo` 用于显示。

已识别的 10 个 Fork 项目（通过 GitHub API 逐个核对仓库的 `fork` 与 `parent` 字段得到）：

| 站点项目 | 可见性 | 上游仓库 | 说明 |
| --- | --- | --- | --- |
| Cloud Mail | 公开 | `maillab/cloud-mail` | 邮箱服务，改造成自己的部署 |
| MoonTVPlus | 公开 | `mtvpls/MoonTVPlus` | 基于 MoonTV v100 的增强版 |
| Danmu API | 公开 | `huangxd-/danmu_api` | 多平台弹幕接口 |
| Cf-tmdb | 公开 | `Oheyu99/tmdb` | TMDB 代理 |
| OpenListNext | 公开 | `Polonium-salts/openlistnext` | OpenList 的 Node 重写分支 |
| Flare Stack Blog | 公开 | `du2333/flare-stack-blog` | Cloudflare 全栈博客 CMS |
| NeriPlayer | 公开 | `cwuom/NeriPlayer` | 原生 Android 音频播放器 |
| Umami | 私有 | `umami-software/umami` | 网站分析平台 |
| SVAF | 私有 | `Kemeow0815/svaf` | SvelteKit 个人站 |
| AcoFork Forum | 私有 | `imysen/EasyMoments` | 论坛后端 API |

公开可见的 21 个项目里为 **原创 14 / Fork 二开 7**；其余 9 个（含 4 个私有）为原创。

### 2.4 分类体系：单值、六类

分类用 6 个粒度适中的 key，既能筛出有意义的子集，又不至于每类只有一两个项目：

| key | 名称 | 包含项目（示例） |
| --- | --- | --- |
| `app` | 应用与工具 | INU Space、旅记、MeowPortal、CodeDeck、云盘、Cloud Mail、AcoFork Forum |
| `infra` | 云与基础设施 | cf-ip-optimizer、OpenListNext、Umami、EdgeTunnel |
| `media` | 影音与内容 | MoonTVPlus、Danmu API、Cf-tmdb、NeriPlayer、TV 直播源 |
| `ai` | AI 与自动化 | CodeDeck、Nova AI、RP-Hub、每日签到控制台 |
| `site` | 站点与博客 | Dev Portfolio Hub、Westworld 官网、博客、Flare Stack Blog、SVAF |
| `lab` | 实验与学习 | 留给后续实验性项目 |

分类是**单值**字段（一个项目只归一类），避免多标签带来的筛选歧义；技术栈仍由 `tech_stack` 数组承担，两者互不替代。

### 2.5 前台信息架构

**首页**

- 统计栏从 3 栏扩为 4 栏：公开展示、原创项目、Fork 二开、累计 Star；移动端自动排成 2×2。
- 筛选拆成两行：第一行状态标签 + 搜索；第二行分类下拉 + 来源分段开关（全部 / 原创 / Fork 二开，带实时数量）。各筛选器联动：来源数量随搜索 / 分类 / 技术栈变化，状态数量随来源变化。
- 选中 Fork 时按钮下方给一行解释文案，避免第一次来的访客看不懂。
- 项目卡片：标题后加 `Fork` 小徽章（悬停提示上游 `owner/repo`），信息行在大屏补充分类名；长度过长时标题截断而不是把徽章挤走。

**详情页**

- 顶部信息行显示 `Fork 自 owner/repo`；标题下方用一条细边框提示条说明二次开发关系并链接上游。
- 操作按钮按来源调整：原创显示「开源仓库」；Fork 显示「我的 Fork」+「上游仓库」。
- 右栏信息表新增「项目来源」「分类」两行。
- 新增「相关项目」（最多 3 个）：在 Worker 侧按「同分类 +2 分，每个共享技术栈 +1 分」打分，分数为 0 的丢弃，同分按 Star 降序；没有命中就不渲染这个区块。打分逻辑只放后端，前端只负责展示。

**更新动态页 `/updates`**

- 聚合所有公开项目的更新日志，按年份分组倒序：左侧日期与版本号，右侧项目名（可跳详情）+ 标题 + Markdown 正文。
- 正文超过 120 字折叠成 3 行，可展开全文；底部「加载更早的动态」增量加载。
- 入口放在顶部导航「动态」，同时加入 `sitemap.xml`；`/rss.xml` 原本已覆盖全站更新日志。

### 2.6 后台信息架构与功能

侧边栏导航重排为四组：概览 / 内容（项目管理、更新日志、媒体库、项目巡检）/ 集成（GitHub、Cloudflare、MCP 与 AI）/ 系统（操作日志、站点设置）。

| 功能 | 设计要点 |
| --- | --- |
| **概览** | 4 张指标卡（项目、更新日志、媒体文件、置顶）+ 状态分布条 + 技术栈 Top 6 + 最近项目 / 更新日志 / 操作 + 快捷入口 |
| **项目管理** | 来源 / 分类筛选；勾选多行后批量改可见性、状态、分类、置顶、删除；行内一键置顶 |
| **更新日志** | 跨项目时间线、按项目筛选、右侧新增表单、长内容折叠并可展开为 Markdown、RSS 入口、删除 |
| **媒体库** | R2 图片网格、拖选批量上传、复制链接、查看原图、删除；每张图显示被哪些项目引用，删除前提示影响范围 |
| **操作日志** | 按操作类型筛选、分页追加、详情抽屉 |
| **命令面板** | `⌘K / Ctrl+K`：搜索页面与项目，执行新建项目、同步 Releases、切换主题、打开前台、退出登录 |
| **项目巡检** | 详见 2.7 |
| **站点设置** | 外观三张卡片、数据备份导出、运行环境说明、最近操作 |

### 2.7 项目巡检的设计

目标：把「哪些项目信息不全」变成一张可执行的清单，而不是靠人工逐个翻。

**完整性评分**（只针对公开项目，满分 100）：

| 规则 key | 规则 | 级别 | 扣分 | 判定 |
| --- | --- | --- | --- | --- |
| `no_cover` | 缺少封面图 | 建议完善（warn） | 10 | `cover_image` 为空 |
| `thin_summary` | 简介过短 | 建议完善 | 10 | `summary` 少于 10 字 |
| `thin_description` | 缺少详细介绍 | 建议完善 | 10 | `description` 少于 60 字 |
| `no_tech` | 未填写技术栈 | 建议完善 | 10 | `tech_stack` 为空 |
| `no_repo` | 缺少仓库链接 | 可选（info） | 3 | `repo_url` 为空 |
| `no_demo` | 缺少在线地址 | 可选 | 3 | `demo_url` 为空 |
| `no_changelog` | 没有更新日志 | 可选 | 3 | 该项目无任何 changelog |

页面展示：平均分、待完善 / 可选总数、按问题分组的项目列表（点项目直接跳编辑页）、右侧按得分升序的逐项目列表（得分 ≥85 绿、≥65 琥珀、其余红）。当前 21 个公开项目平均 91 分，12 项缺封面、26 项可选优化。

**链接可达性检测**：点击后 Worker 对公开项目的 `demo_url` 与 `repo_url` 发起 GET 请求：

- 跟随重定向，8 秒超时，并发 4，单次最多检测 36 个地址（去重后截断，返回 `truncated` 标记）
- 只读状态码，不读取正文（拿到响应头后 `res.body.cancel()`）
- 异常项排在表格最前；**403 / 429 单独标注「可能反爬」，不直接判死**，并在页面写明结果仅供参考
- 检测动作写入审计日志（`health.checkLinks`）

实测检出 2 个返回 404 的演示地址：`danmu-api.mr-jijiayi.workers.dev`、`openlistnext.mr-jijiayi.workers.dev`，已反馈用户确认。

### 2.8 数据备份导出

站点设置页「数据备份」卡片调用 `GET /api/admin/export`，下载 `dev-portfolio-backup-YYYYMMDD.json`：

- 包含：全部项目（含 `upstream_repo`、`category`、技术栈、画廊）及其更新日志、站点与社交设置
- 不包含：AI API Key、MCP 认证信息等敏感配置
- 响应头带 `Content-Disposition: attachment`；导出动作写审计日志（`data.export`）

### 2.9 关键取舍

| 取舍 | 决定 | 理由 |
| --- | --- | --- |
| 是否存 `is_fork` | 不存，由 `upstream_repo` 推导 | 单一真源，避免不同步 |
| 分类多标签还是单值 | 单值 + 数组字段 `tech_stack` 并存 | 筛选语义清晰 |
| 是否引入 shadcn / Radix / Motion | 不引入 | 它们是 React 生态，当前为 Vue 3；用 CSS 令牌与原生交互实现等价效果 |
| 巡检定时还是手动 | 手动触发 | 定时需要 Cloudflare Cron + 状态存储，放到后续规划 |
| 备份是否支持导入 | 只导出 | 导入需要设计 slug 冲突处理与合并策略，单独设计更稳妥 |
| 链接检测结果如何判定 | 403/429 标「可能反爬」 | Worker 出口 IP/UA 常被站点拦截，不能一概当作失效 |
| R2 图片是否公开桶 | 继续走 `/api/assets/*` 代理 | 私有项目的封面不泄露；公开接口只返回对象 key |

---

## 3. 改动总览

### 3.1 提交记录

| 提交 | 时间 | 内容 |
| --- | --- | --- |
| `5e10a0b` | 2026-12-19 23:16 | `feat(ui,admin)` 视觉提亮与三层圆角体系、后台三态主题、命令面板、媒体库 / 更新日志 / 操作日志 / 批量操作（24 文件，+1993 / −342） |
| `068ade7` | 2026-12-19 23:27 | `feat` 区分原创 / Fork 来源与项目分类，新增项目巡检、数据备份、更新动态页，修复主题切换卡顿（26 文件，+1343 / −62） |

### 3.2 新增文件职责

| 文件 | 行数 | 职责 |
| --- | --- | --- |
| `worker/routes/ops.ts` | 282 | 项目巡检评分、链接可达性检测、JSON 备份导出 |
| `worker/lib/meta.ts` | 28 | 分类与 Fork 判定的后端共享常量 |
| `migrations/0002_project_meta.sql` | 23 | `upstream_repo` / `category` 字段与回填数据 |
| `src/views/admin/Health.vue` | 301 | 项目巡检页 |
| `src/views/admin/Changelogs.vue` | 214 | 跨项目更新日志管理页 |
| `src/views/admin/Assets.vue` | 211 | 媒体库页 |
| `src/views/admin/Logs.vue` | 118 | 操作日志页 |
| `src/views/Updates.vue` | 164 | 前台更新动态页 |
| `src/components/CommandPalette.vue` | 267 | 后台命令面板 |
| `src/lib/ui.ts` | 8 | 命令面板共享开关状态 |
| `docs/feature-design.md` | 130 | 功能设计说明 |

### 3.3 后端接口变更清单

| 方法 | 路径 | 变更 |
| --- | --- | --- |
| GET | `/api/public/projects` | 新增查询参数 `category`、`source=original\|fork`；返回 `upstream_repo`、`category` |
| GET | `/api/public/projects/:slug` | 新增 `related`（相关项目最多 3 个） |
| GET | `/api/public/changelogs` | 新增公开更新动态（`limit` / `offset`，仅公开项目） |
| GET | `/api/admin/overview` | `stats.fork`；最近项目查询带上 `upstream_repo`、`category` |
| GET | `/api/admin/changelogs` | 跨项目日志列表（可按 `project_id` 筛选，带 `offset`） |
| POST | `/api/admin/projects/batch` | 新增 `action=category`；支持 `visibility / status / pin / unpin / delete` |
| GET | `/api/admin/assets` | R2 媒体文件列表（含每张图被哪些项目引用） |
| DELETE | `/api/admin/assets/*` | 删除 R2 对象，校验引用 |
| GET | `/api/admin/audit` | 新增 `offset` 与 `action` 筛选 |
| GET | `/api/admin/health` | 项目巡检评分与问题分组 |
| POST | `/api/admin/health/links` | 批量链接可达性检测 |
| GET | `/api/admin/export` | 导出 JSON 备份 |

---

## 4. 关键 diff 说明

### 4.1 数据库迁移：新增两个字段并回填

`migrations/0002_project_meta.sql`：

```sql
ALTER TABLE projects ADD COLUMN upstream_repo TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN category TEXT DEFAULT '';

UPDATE projects SET upstream_repo = 'https://github.com/maillab/cloud-mail' WHERE slug = 'cloud-mail' AND upstream_repo = '';
-- … 其余 9 个 Fork 上游同理

UPDATE projects SET category = 'app'   WHERE slug IN ('inu-space', 'travelog-multiplatform', 'meowportal', …) AND category = '';
UPDATE projects SET category = 'infra' WHERE slug IN ('cf-ip-optimizer', 'openlistnext', 'umami', 'edgetunnel') AND category = '';
UPDATE projects SET category = 'media' WHERE slug IN ('moontvplus', 'danmu-api', 'tmdb', 'neriplayer', 'tvzhibo1080p', 'neriplayer-backup') AND category = '';
UPDATE projects SET category = 'ai'    WHERE slug IN ('codedeck', 'nova-ai', 'rp-hub', 'workbuddy-trae-checkin') AND category = '';
UPDATE projects SET category = 'site'  WHERE slug IN ('flare-stack-blog', 'westworld-mc-next', 'dev-portfolio-hub', 'my-blog', 'svaf', 'jijiayi0626-2025') AND category = '';
```

回填条件都带 `AND upstream_repo = ''` / `AND category = ''`，重复执行不会覆盖后台手工修改过的值。已通过 `wrangler d1 migrations apply --remote` 应用到线上 D1。

### 4.2 共享常量 `worker/lib/meta.ts`

前后台共用同一套分类 key 与判定函数，前端对应实现在 `src/lib/format.ts`（`CATEGORY_OPTIONS`、`categoryLabel`、`isForkProject`、`upstreamName`）：

```ts
export const CATEGORY_VALUES = CATEGORIES.map((c) => c.value) as readonly string[]

/** 有上游仓库地址即视为 Fork 二开 */
export function isFork(upstreamRepo?: string | null): boolean {
  return !!String(upstreamRepo || '').trim()
}

export function upstreamFullName(url?: string | null): string {
  const m = /github\.com\/([^/]+)\/([^/?#]+)/i.exec(String(url || ''))
  if (!m) return String(url || '').replace(/^https?:\/\//, '')
  return `${m[1]}/${m[2].replace(/\.git$/, '')}`
}
```

前端解析上游名的实现同样用正则提取 `owner/repo`，并去掉 `.git` 后缀；解析失败时退回为去掉协议头的原始 URL。

### 4.3 公开接口：筛选与相关推荐

`worker/routes/public.ts`：

```ts
publicRoutes.get('/projects', async (c) => {
  const { q, tech, status, category, source } = c.req.query()
  const rows = await dbAll<any>(
    c.env,
    `SELECT id, slug, name, summary, cover_image, demo_url, repo_url, tech_stack, status, pinned, stars,
            language, description, updated_at, upstream_repo, category
     FROM projects WHERE visibility = 'public'
     ORDER BY pinned DESC, sort_order ASC, updated_at DESC`,
  )
  // …
  if (category) list = list.filter((p) => p.category === category)
  if (source === 'fork') list = list.filter((p) => !!String(p.upstream_repo || '').trim())
  if (source === 'original') list = list.filter((p) => !String(p.upstream_repo || '').trim())
  return c.json({ code: 0, data: { list } })
})
```

筛选仍在内存完成而不是拼 SQL：公开项目只有 21 个，前端与后端各自过滤的开销可以忽略；同时避免了 D1 对动态 `LIKE` 模式长度的限制（之前 `assets` 接口踩过 `LIKE pattern too complex` 的坑）。

详情接口新增相关项目打分：

```ts
const pool = await dbAll<any>(
  c.env,
  `SELECT id, slug, name, summary, cover_image, tech_stack, status, stars, language, category, upstream_repo, updated_at
   FROM projects WHERE visibility = 'public' AND id != ?
   ORDER BY updated_at DESC LIMIT 30`,
  [project.id],
)
const myTech: string[] = parseJsonArray(project.tech_stack)
const scored = pool
  .map((r) => {
    const tech = parseJsonArray(r.tech_stack)
    const shared = tech.filter((t: string) => myTech.includes(t)).length
    const sameCat = project.category && r.category === project.category ? 1 : 0
    return { ...r, tech_stack: tech, score: sameCat * 2 + shared }
  })
  .filter((r) => r.score > 0)
  .sort((a, b) => b.score - a.score || (b.stars || 0) - (a.stars || 0))
  .slice(0, 3)
  .map(({ score, ...rest }) => rest)
```

新增公开更新动态接口：

```ts
publicRoutes.get('/changelogs', async (c) => {
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 20), 1), 100)
  const offset = Math.max(Number(c.req.query('offset') || 0), 0)
  const list = await dbAll<any>(
    c.env,
    `SELECT cl.id, cl.project_id, cl.version, cl.title, cl.content, cl.released_at,
            p.name AS project_name, p.slug AS project_slug, p.category AS project_category
     FROM changelogs cl JOIN projects p ON p.id = cl.project_id
     WHERE p.visibility = 'public'
     ORDER BY cl.released_at DESC, cl.id ASC LIMIT ? OFFSET ?`,
    [limit, offset],
  )
  // … total / hasMore
})
```

注意 `ORDER BY cl.released_at DESC, cl.id ASC`：同日多条日志按 id 升序，保证时间线里版本顺序与录入顺序一致（此前同步 releases 时踩过排序问题）。

### 4.4 GitHub 导入自动识别 Fork

`worker/routes/github.ts` 的 `importRepoAsProject()`：

```diff
+  const upstreamRepo = repo.fork && repo.parent?.html_url ? String(repo.parent.html_url) : ''
   const res = await dbRun(
     env,
-    `INSERT INTO projects (slug, name, summary, description, demo_url, repo_url, tech_stack, status, visibility, sort_order, stars, language, last_synced_at)
-     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
+    `INSERT INTO projects (slug, name, summary, description, demo_url, repo_url, tech_stack, status, visibility, sort_order, stars, language, upstream_repo, last_synced_at)
+     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
     [
       // …
+      upstreamRepo,
     ],
   )
```

以后从 GitHub 批量导入仓库时，fork 会自动带上上游地址，不需要手工补标。

### 4.5 巡检与导出接口 `worker/routes/ops.ts`

规则表驱动的评分：

```ts
const RULES: { key: string; label: string; hint: string; level: 'warn' | 'info'; test: (p: any, hasLog: boolean) => boolean }[] = [
  { key: 'no_cover', label: '缺少封面图', level: 'warn', test: (p) => !String(p.cover_image || '').trim(), … },
  { key: 'thin_summary', label: '简介过短', level: 'warn', test: (p) => String(p.summary || '').trim().length < 10, … },
  { key: 'thin_description', label: '缺少详细介绍', level: 'warn', test: (p) => String(p.description || '').trim().length < 60, … },
  { key: 'no_tech', label: '未填写技术栈', level: 'warn', test: (p) => parseArr(p.tech_stack).length === 0, … },
  { key: 'no_repo', label: '缺少仓库链接', level: 'info', test: (p) => !String(p.repo_url || '').trim(), … },
  { key: 'no_demo', label: '缺少在线地址', level: 'info', test: (p) => !String(p.demo_url || '').trim(), … },
  { key: 'no_changelog', label: '没有更新日志', level: 'info', test: (_p, hasLog) => !hasLog, … },
]
```

评分时每条建议项扣 10 分、可选项扣 3 分，`score = max(0, 100 − 扣分)`；日志数量用一次 `GROUP BY project_id` 查出后在内存映射，避免逐项目查询。

链接检测的并发控制与探测函数：

```ts
async function probe(url: string) {
  const started = Date.now()
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; DevPortfolioHealthCheck/1.0)', … },
      signal: AbortSignal.timeout(8000),
    })
    try { await res.body?.cancel() } catch { /* 丢弃正文即可 */ }
    return { status: res.status, ok: res.status < 400, ms: Date.now() - started, error: '' }
  } catch (e: any) {
    return { status: 0, ok: false, ms: Date.now() - started, error: e?.name === 'TimeoutError' ? '请求超时' : e?.message || '无法访问' }
  }
}

// 4 个 worker 从同一队列取任务，结果按「失败优先」排序
await Promise.all(Array.from({ length: Math.min(4, queue.length) }, () => worker()))
results.sort((a, b) => Number(a.ok) - Number(b.ok) || a.project_id - b.project_id)
```

导出接口只读取 `settings` 表里 `site_%` 与 `social_%` 前缀的公开设置，从查询层面就排除了 AI Key 与 MCP 认证信息。

### 4.6 批量操作新增分类

`worker/routes/projects.ts`：

```ts
} else if (action === 'category') {
  const value = CATEGORY_VALUES.includes(body.value) ? body.value : ''
  await dbRun(c.env, `UPDATE projects SET category = ?, updated_at = datetime('now') WHERE id IN (${ph})`, [
    value,
    ...ids,
  ])
  await audit(c.env, user?.name || 'admin', 'project.batch.category', 'project', ids.join(','), { value, count: ids.length })
}
```

非法值统一落为「未分类」（空字符串），与前端批量下拉里的「未分类」选项对应；每种批量动作都写一条审计日志。

### 4.7 路由挂载与 sitemap

```diff
# worker/index.ts
+import opsRoutes from './routes/ops'
 admin.route('/', projectsRoutes)
+admin.route('/', opsRoutes)

# worker/routes/feed.ts
+    `<url><loc>${esc(base)}/updates</loc><changefreq>daily</changefreq><priority>0.7</priority></url>`,
```

巡检与导出接口挂载在 `requireAuth` 之后，与其余后台接口共用登录态。

### 4.8 主题切换修复：三态 + 即时切换

`src/lib/theme.ts` 第二轮新增的部分：

```ts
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
```

对应 CSS 在 `src/style.css`：

```css
html.theme-switching *,
html.theme-switching *::before,
html.theme-switching *::after {
  transition: none !important;
  animation: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
```

同时删除了原先 `body` 上的 `transition: background-color 0.25s, color 0.25s`——它会强制整页在切换时做颜色插值，是卡顿的来源之一。

第一轮实现的 `ThemeMode` 三态接口：

```ts
export type ThemeMode = 'light' | 'dark' | 'system'

const mode = ref<ThemeMode>('system')
const resolved = ref<'light' | 'dark'>('dark')

function compute(): 'light' | 'dark' {
  if (mode.value === 'system') return mq?.matches ? 'dark' : 'light'
  return mode.value
}

export function setTheme(m: ThemeMode) {
  mode.value = m
  localStorage.setItem(STORAGE_KEY, m)
  apply()
}

export function useTheme() {
  return { mode, theme: resolved, setTheme, toggleTheme }
}
```

`initTheme()` 还会注册 `matchMedia('(prefers-color-scheme: dark)')` 的 `change` 监听，只有当前处于 `system` 模式时才重新应用。

### 4.9 首屏主题脚本 `index.html`

```html
<script>
  // 首屏前先确定主题，避免浅色用户看到一闪而过的深色页面
  ;(function () {
    try {
      var s = localStorage.getItem('dph_theme') || 'system'
      var d = s === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : s === 'dark'
      document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light')
    } catch (e) {}
  })()
</script>
```

### 4.10 首页：四栏统计、双行筛选、来源分段

`src/views/Home.vue` 的筛选计算拆成三层，保证各筛选器的计数彼此一致：

```ts
/** 搜索 + 技术 + 分类后的集合（不含状态与来源），用于计算各来源数量 */
const preFiltered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  return projects.value.filter((p) => {
    if (tech.value && !(p.tech_stack || []).includes(tech.value)) return false
    if (category.value && p.category !== category.value) return false
    if (kw) {
      const hay = `${p.name} ${p.summary} ${p.excerpt || ''} ${(p.tech_stack || []).join(' ')}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

/** 再叠加来源筛选（原创 / Fork），用于各状态的数量 */
const baseFiltered = computed(() => {
  if (!source.value) return preFiltered.value
  return preFiltered.value.filter((p) => (source.value === 'fork' ? isForkProject(p) : !isForkProject(p)))
})
```

来源分段的按钮用 `aria-pressed` 标记状态，颜色只用 `--surface-2` / `--muted` 两档，不额外引入颜色：

```html
<button
  v-for="opt in sourceOptions"
  :key="opt.value || 'all'"
  class="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[12.5px] transition-colors"
  :class="source === opt.value ? 'bg-[var(--surface-2)] text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text-2)]'"
  :aria-pressed="source === opt.value"
  @click="source = opt.value"
>
  {{ opt.label }}
  <span class="mono text-[10px] opacity-70">{{ opt.count }}</span>
</button>
```

### 4.11 卡片与详情页的来源标识

`src/components/ProjectCard.vue`：

```diff
         <h3 class="text-[15px] font-semibold tracking-tight text-[var(--text)] transition-colors group-hover:text-[var(--accent)]">
+        <h3 class="truncate text-[15px] font-semibold tracking-tight text-[var(--text)] transition-colors group-hover:text-[var(--accent)]">
           {{ project.name }}
         </h3>
+        <span
+          v-if="isForkProject(project)"
+          class="tag shrink-0 !gap-1 !px-1.5 !py-0 !text-[10px]"
+          :title="`Fork 自 ${upstreamName(project.upstream_repo)}，二次开发`"
+        >
+          <GitFork :size="9" /> Fork
+        </span>
       </div>
```

信息行末尾在大屏补充分类名：

```html
<span v-if="categoryLabel(project.category)" class="hidden lg:inline">{{ categoryLabel(project.category) }}</span>
```

`src/views/ProjectDetail.vue` 顶部提示条：

```html
<div
  v-if="project.upstream_repo"
  class="mt-5 inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[12.5px] text-[var(--text-2)]"
>
  <GitFork :size="13" class="text-[var(--accent)]" />
  <span>本项目 Fork 自</span>
  <a :href="project.upstream_repo" target="_blank" rel="noopener"
     class="mono font-medium text-[var(--text)] underline-offset-4 hover:text-[var(--accent)] hover:underline">
    {{ upstreamName(project.upstream_repo) }}
  </a>
  <span class="text-[var(--muted)]">，在其基础上二次开发</span>
</div>
```

按钮区按来源切换文案并多给一个上游仓库入口：

```diff
-          <a v-if="project.repo_url" :href="project.repo_url" …><Github :size="14" /> 开源仓库</a>
+          <a v-if="project.repo_url" :href="project.repo_url" …><Github :size="14" /> {{ project.upstream_repo ? '我的 Fork' : '开源仓库' }}</a>
+          <a v-if="project.upstream_repo" :href="project.upstream_repo" …><GitFork :size="14" /> 上游仓库</a>
```

### 4.12 更新动态页 `src/views/Updates.vue`

- 进入时请求 `/api/public/changelogs?limit=20`，按 `released_at` 的年份分组
- 每条日志左侧是日期与版本号（`mono` 字体），右侧是项目名链接、标题与正文
- 正文超过 120 字时折叠为 3 行（`line-clamp-3`），展开后走 `renderMarkdown()` 渲染
- 底部「加载更早的动态」按 `offset` 追加，返回 `hasMore=false` 时隐藏

导航栏同步新增入口（`src/components/NavBar.vue`）：

```diff
 const links = [
   { to: '/', label: '项目' },
+  { to: '/updates', label: '动态' },
   { to: '/about', label: '关于' },
 ]
```

### 4.13 后台：三态外观、命令面板与新页面

**外观下拉**（`AdminLayout.vue`）：顶栏按钮 `aria-label="切换外观"` 展开菜单，三项分别为浅色 / 深色 / 跟随系统，每项带图标与说明，当前选中项打勾；菜单用透明遮罩层点击关闭，不依赖额外依赖库。移动端抽屉与顶部栏共用同一份导航数据（四组），并统一用 `lg:!hidden` / `sm:!hidden` 这类带 `!` 的写法覆盖 `btn` 自带样式，避免与自定义类冲突导致按钮显隐错乱。

**命令面板**（`CommandPalette.vue` + `lib/ui.ts`）：

- 全局监听 `⌘K / Ctrl+K` 开关，`Escape` 关闭
- 数据来源分两类：静态页面项（10 个后台页面）与异步拉取的项目列表
- 支持关键词过滤、上下键移动、回车执行；执行动作包括跳转、新建项目、同步 GitHub Releases、切换主题、打开前台、退出登录
- `paletteOpen` 放在模块级 ref，Dashboard 的「快捷入口」与 AdminLayout 共用

**新增页面**：

| 页面 | 路由 | 关键交互 |
| --- | --- | --- |
| 更新日志 | `/admin/changelogs` | 左侧时间线与筛选，右侧表单新增；长正文可展开为 Markdown |
| 媒体库 | `/admin/assets` | 网格卡片，底部常驻「复制链接 / 查看原图 / 删除」；显示引用项目数 |
| 项目巡检 | `/admin/health` | 顶部四指标、问题分组、逐项目得分条、一键链接检测 |
| 操作日志 | `/admin/logs` | 按操作筛选、分页追加、详情展开 |
| 数据备份 | 设置页卡片 | 下载 JSON，按钮有导出中状态 |

**项目编辑页**新增两个字段（`ProjectEdit.vue`）：

```diff
+          <div class="field">
+            <label class="label">项目分类</label>
+            <select v-model="form.category" class="select">
+              <option value="">未分类</option>
+              <option v-for="c in CATEGORY_OPTIONS" :key="c.value" :value="c.value">{{ c.label }}</option>
+            </select>
+          </div>
…
+          <div class="field">
+            <label class="label">Fork 上游仓库（选填）</label>
+            <input v-model="form.upstream_repo" class="input mono" placeholder="https://github.com/owner/repo" />
+            <p class="mt-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
+              留空表示原创项目；填写后前台会标注「Fork 二开」并链接到上游仓库。
+            </p>
+          </div>
```

**项目列表**（`Projects.vue`）新增来源与分类两个筛选、批量改分类，以及名称旁的 Fork 徽标；批量操作的下拉统一通过 `onBatchSelect(action, event)` 处理并在选择后复位为占位项，避免受控值与 DOM 状态不同步。

### 4.14 样式层的其他修正

| 位置 | 改动 | 原因 |
| --- | --- | --- |
| 复选框 | `input[type="checkbox"]` 改为 `appearance: none` 自绘，未选中时有 1.5px `--border-strong` 描边 | 原生复选框在浅色卡片上几乎看不见 |
| 顶栏 | 半透明底 + `backdrop-blur-xl`，底部 1px 分隔线 | 滚动时内容与导航分层 |
| 表格 | 移动端给 `min-w-[760px]` / `min-w-[680px]`，外层横向滚动 | 窄屏不再挤成一列 |
| 标签 | `.tag` 加 `white-space: nowrap` | 防止「Fork」「已置顶」被折成两行 |
| 命令面板输入框 | `.cmdk-input:focus-visible { outline: none }` | 容器已有边框，避免出现双层焦点框 |
| 更新日志展开按钮 | 加 `block w-fit` | 避免在窄屏上撑满整行 |
| 滚动条 | 细化并加圆角 | 与整体圆角风格一致 |

---

## 5. 验证记录

| 项目 | 方式 | 结果 |
| --- | --- | --- |
| 类型检查 / 构建 | `pnpm typecheck && pnpm build` | 通过 |
| 数据库迁移 | `wrangler d1 migrations apply --remote` | `0002_project_meta.sql` 应用成功，10 条上游与分类回填生效 |
| 线上部署 | `wrangler deploy` | 两次均成功，`dev.inumc.dpdns.org` 可访问 |
| 公开接口 | `GET /api/public/projects?source=fork`、`/projects/cloud-mail`、`/changelogs` | Fork 过滤返回 7 项；详情返回上游、分类、相关项目；动态分页正常 |
| 巡检接口 | `GET /api/admin/health`、`POST /api/admin/health/links` | 平均 91 分；链接检测返回状态码与耗时，2 个 404 被排在列表最前 |
| 备份接口 | `GET /api/admin/export` | 返回 version 1，含 30 个项目与 16 条日志，不含敏感配置 |
| 批量接口 | `POST /api/admin/projects/batch` pin / unpin | 返回成功并写审计日志（测试后已取消置顶） |
| 主题切换性能 | Playwright 连续切换 4 次，记录 PerformanceObserver 与帧耗时 | 每次约 22–39ms，无 long task；桌面与 390px 均通过 |
| 页面走查 | Playwright 截图首页（含 Fork 筛选）、详情、动态、巡检、批量条、编辑页、设置、移动端 | 布局正常，控制台零报错，390px 无横向溢出 |

---

## 6. 遗留问题与后续规划

### 6.1 已知问题

| 项目 | 说明 |
| --- | --- |
| 2 个失效的演示链接 | `danmu-api.mr-jijiayi.workers.dev`、`openlistnext.mr-jijiayi.workers.dev` 返回 404，待确认是已下线还是换了域名 |
| 8 个 workers.dev 项目缺封面 | 沙箱环境无法解析该子域，未自动截图，需要手动上传 |
| Cloudflare Token 缺 `Zone:DNS:Edit` | 后台 DNS 标签页会报错，补权限即可 |
| IMU 通行证未配置 | 当前使用密码登录，`IMU_CLIENT_ID` / `IMU_CLIENT_SECRET` 待填 |
| AI 功能需手动配置 | 后台填写 Base URL / 模型 / API Key 后才可用 |
| 凭据轮换 | 此前明文出现过的 Cloudflare Token 与 GitHub PAT 建议尽快轮换 |

### 6.2 后续可做（尚未实现）

| 优先级 | 功能 | 理由 |
| --- | --- | --- |
| 高 | 定时巡检（Cron Trigger 每周跑一次链接检测并写 KV，异常才提醒） | 巡检目前需手动点，定时后才能及时发现演示站挂掉 |
| 中 | 导入 JSON 恢复备份 | 目前只有导出；导入需处理 slug 冲突与合并策略 |
| 中 | 项目草稿状态 | 写一半的项目现在只能设为私有，草稿可让「私有」保持真正私密用途 |
| 低 | 项目访问统计 | 需要引入 Analytics Engine 或自建计数，当前流量收益有限 |
| 低 | 更新动态按项目订阅过滤 | RSS 已支持全站订阅，项目多起来后再加 |

---

## 附录：文件级变更统计（`208829d..068ade7`）

| 文件 | 新增 | 删除 |
| --- | ---: | ---: |
| `src/views/admin/Health.vue` | 301 | 0 |
| `worker/routes/ops.ts` | 282 | 0 |
| `src/components/CommandPalette.vue` | 267 | 0 |
| `src/views/admin/Dashboard.vue` | 246 | 74 |
| `src/views/admin/Changelogs.vue` | 214 | 0 |
| `src/views/admin/Assets.vue` | 211 | 0 |
| `src/style.css` | 209 | 93 |
| `src/views/admin/AdminLayout.vue` | 207 | 53 |
| `worker/routes/projects.ts` | 194 | 4 |
| `src/views/Updates.vue` | 164 | 0 |
| `src/views/admin/Projects.vue` | 155 | 12 |
| `src/views/admin/Settings.vue` | 154 | 54 |
| `docs/feature-design.md` | 130 | 0 |
| `src/views/admin/Logs.vue` | 118 | 0 |
| `src/views/ProjectDetail.vue` | 82 | 8 |
| `src/views/Home.vue` | 74 | 19 |
| `src/lib/theme.ts` | 49 | 9 |
| `worker/routes/public.ts` | 48 | 3 |
| `src/lib/format.ts` | 34 | 0 |
| `README.md` | 32 | 18 |
| `src/views/admin/ProjectEdit.vue` | 30 | 10 |
| `worker/lib/meta.ts` | 28 | 0 |
| `migrations/0002_project_meta.sql` | 23 | 0 |
| `src/components/ProjectCard.vue` | 14 | 6 |
| `index.html` | 10 | 0 |
| `src/views/admin/GithubManage.vue` | 8 | 8 |
| `src/lib/ui.ts` | 8 | 0 |
| `src/views/admin/AiMcp.vue` | 7 | 7 |
| `src/components/NavBar.vue` | 6 | 5 |
| `src/router.ts` | 5 | 0 |
| `worker/routes/github.ts` | 4 | 2 |
| `worker/index.ts` | 2 | 0 |
| `src/views/admin/CloudflareManage.vue` | 1 | 1 |
| `worker/routes/feed.ts` | 1 | 0 |
| **合计（34 个文件）** | **3318** | **386** |

查看完整 diff 的命令：

```bash
git show 5e10a0b          # 第一轮：视觉体系与后台运维功能
git show 068ade7          # 第二轮：来源/分类、巡检、备份、动态页、主题修复
git diff 208829d..068ade7 # 两轮合并后的完整改动
```
