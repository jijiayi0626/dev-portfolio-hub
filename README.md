# Dev Portfolio Hub

个人开源项目展示与管理平台 —— **一个 Cloudflare Worker 同时托管 Vue 3 前端与 Hono API**，数据存 D1、图片放 R2、会话与缓存用 KV。前台是对外的作品集，后台是站长自己的控制台。

## 功能

### 前台（无需登录）

- 项目卡片流：封面 / 斜纹占位、简介、技术栈标签、维护状态、分类、Fork 徽章、Star、更新时间
- 搜索 + 按状态 / 技术栈 / 分类 / 来源（原创 / Fork 二开）筛选；顶部统计区分原创与 Fork 数量
- 项目详情：图片画廊、Markdown 正文、在线预览与仓库链接、Fork 上游说明与上游仓库、更新日志时间线、相关项目推荐
- 更新动态页 `/updates`：聚合所有公开项目的版本记录，按年分组、可展开全文与分页加载
- 深/浅色主题、响应式布局、About 页
- `/rss.xml`（项目与更新日志动态）、`/sitemap.xml`、`/robots.txt`
- 功能设计说明见 [docs/feature-design.md](docs/feature-design.md)
- 设计思路与改动 diff 合集见 [docs/design-and-changes.md](docs/design-and-changes.md)

### 后台（登录后可见）

| 模块 | 说明 |
| --- | --- |
| **概览** | 项目 / 更新日志 / 媒体 / 操作数统计，状态分布与技术栈 Top，最近项目、最近日志与审计 |
| **项目管理** | 项目 CRUD、置顶 / 排序、公开 / 私有切换、**项目分类**、**Fork 上游仓库**；按来源 / 分类筛选；**勾选后批量改可见性、状态、分类、置顶或删除**；行内快捷置顶；Markdown 编辑器（实时预览）；封面上传与多图画廊；更新日志增删；「AI 生成简介」 |
| **更新日志** | 跨项目时间线、按项目筛选、新增 / 删除日志、长内容折叠与 Markdown 展开、RSS 入口 |
| **媒体库** | R2 图片网格、上传、复制链接、查看原图、删除；显示每张图被哪些项目引用 |
| **项目巡检** | 公开项目完整度评分（缺封面 / 简介过短 / 缺详情 / 无技术栈 / 无仓库 / 无演示 / 无日志），按问题分组跳转编辑；**一键检测演示与仓库链接可达性**（HTTP 状态与耗时，403/429 单独标注） |
| **操作日志** | 全量审计记录，按操作类型筛选、分页加载、详情查看 |
| **GitHub 管理** | 我的仓库（单个 / 一键全部导入为项目）；**GitHub Releases 同步为更新日志**（单个项目或全部）；**我贡献过的外部项目**（年度贡献热力图、PR / Issue / Commit 构成、逐仓库贡献明细）；组织与成员 |
| **Cloudflare 管理** | 账号概览与近 7 天 Workers 请求量；Workers / Pages / D1 / KV / R2 列表；域名与 DNS 记录（新增 / 删除） |
| **MCP 与 AI** | OpenAI 兼容接口配置（主模型 + 备用模型，主模型限流/报错时自动切换重试）；生成简介 / 整理更新日志；基于项目数据的自然语言对话查询；外部 MCP Server 管理与连通性测试（Streamable HTTP） |
| **站点设置** | 外观（浅色 / 深色 / 跟随系统）、站点名称、标题、简介、社交链接、页脚；**导出 JSON 数据备份**（不含 AI Key） |
| **定时任务** | 统一 Cron 调度：全站只占 1 个 `*/5 * * * *` Cron Trigger，按「周期 + 偏移槽位」分派本站链接可达性巡检、GitHub Releases 同步、其他项目的 HTTP 回调，以及 **MC 服务器探测上报**（Java SLP 直连探测 host:port，把在线状态 / 人数 / 版本 / 延迟 POST 给监控 ingest）；可暂停 / 立即运行 / 清空记录，显示每个任务最近结果与耗时；运行状态与结果摘要存 D1（`cron_state`），调度本身不写 KV |

后台支持 **⌘K / Ctrl+K 命令面板**：搜索页面、项目，直接执行新建项目、同步 Releases、切换主题、退出登录等操作。

### 私有项目

`visibility = private` 的项目只出现在后台。**服务端强制过滤**：公开接口不返回其任何字段，详情接口直接 404；其引用的 R2 图片在未登录时也返回 401。不是靠前端隐藏。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | Vue 3 (`<script setup>`) + Vue Router 4 + Pinia + TypeScript + Tailwind CSS v4 |
| 渲染 | marked + DOMPurify（Markdown 渲染后消毒，防 XSS） |
| 后端 | Hono on Cloudflare Workers |
| 存储 | Cloudflare D1（SQLite） / R2 / KV |
| 部署 | **单一 Worker**：Workers Static Assets 托管 `dist/client`，`/api/*` 由 `run_worker_first` 强制进 Worker |
| 工具链 | Vite 6 + pnpm + Wrangler 4 |
| 字体 | Inter Variable + JetBrains Mono（@fontsource 自托管，不请求外部 CDN） |
| 界面风格 | 清爽高对比底色 + 浮层卡片 + 单一朱红强调色；克制圆角（6–12px）、细边框与轻阴影；无蓝紫渐变与塑料光泽 |

### 界面设计约定

改界面时请遵守 `src/style.css` 里的设计令牌，不要引入新的渐变或大圆角：

- **颜色**：只用 `--bg / --surface / --surface-2 / --border / --text / --muted / --accent`，强调色只有朱红 `--accent` 一个；亮色为干净浅灰底 + 纯白卡片，深色为近黑底 + 抬高卡片，保证清晰分层。
- **圆角**：卡片 12px，内部区块 / 按钮 / 输入框 8px，标签 6px；不用 `rounded-full` 做容器。
- **层次**：靠底色差、1px 细边框与轻阴影（`--shadow-sm / --shadow-md`）分层，不使用彩色渐变、发光或玻璃拟态。
- **字体**：标题用 `.display`（紧字距），元信息用 `.mono` / `.eyebrow`，正文 13–15px / 行高 1.7–1.9。
- **主题**：`data-theme="light|dark"` 写在 `<html>` 上；`localStorage.dph_theme` 存 `light | dark | system`，`index.html` 首屏脚本避免闪烁。
- **动效**：只有 150–250ms 的边框、颜色、位移反馈；`prefers-reduced-motion` 下全部关闭。

## 架构

```
浏览器
  └─> Cloudflare Worker（dev-portfolio-hub）
        ├─ /api/*  ──> Hono
        │               ├─ D1   projects / changelogs / settings / audit_logs / mcp_servers
        │               ├─ R2   项目图片（经 /api/assets/* 代理，桶不公开）
        │               ├─ KV   会话、GitHub / 贡献数据缓存、OAuth state
        │               ├─ Cloudflare API v4 + GraphQL（服务端代理）
        │               ├─ GitHub REST + GraphQL（服务端代理）
        │               └─ AI / MCP Server
        └─ 其余路径 ──> Workers Static Assets（Vue SPA）
                          └─ 未命中 → index.html（not_found_handling = single-page-application）
```

**为什么用 API 而不是 MCP 同步数据**：MCP 是给模型调工具的协议，做后台的持续同步、缓存、限流和最小权限控制都不合适。Cloudflare 与 GitHub 的数据一律走官方 API（API Token / GitHub PAT 或 App），MCP 只出现在「MCP 与 AI」模块，作为让模型读写项目数据的工具层。

## 目录结构

```
.
├─ worker/
│  ├─ index.ts              # Hono 入口，挂载路由与鉴权
│  ├─ env.ts                # Env / Session 类型
│  ├─ lib/                  # auth（会话与 CSRF）、db、cf、github、meta（分类与来源）封装
│  └─ routes/               # auth / public / assets / projects / ops（巡检与导出）/ cf / github / ai
├─ src/
│  ├─ views/                # Home、ProjectDetail、Updates、About、Login、NotFound
│  │  └─ admin/             # AdminLayout、Dashboard、Projects、ProjectEdit、Assets、Changelogs、Health、Logs、GithubManage、CloudflareManage、AiMcp、Settings
│  ├─ components/           # NavBar、Footer、ProjectCard、Toasts
│  ├─ stores/               # auth、site
│  └─ lib/                  # api、markdown、format、theme、toast
├─ migrations/              # 0001 初始表结构；0002 项目来源（upstream_repo）与分类（category）
├─ docs/feature-design.md   # 来源、分类、巡检等功能的详细设计说明
├─ docs/design-and-changes.md # 设计思路与代码改动 diff 合集
├─ wrangler.jsonc           # Worker、Static Assets、D1 / R2 / KV 绑定
└─ .github/workflows/       # CI 与自动部署
```

## 本地开发

```bash
pnpm install
cp .dev.vars.example .dev.vars   # 填入 ADMIN_PASSWORD、CF_API_TOKEN、GITHUB_TOKEN 等
pnpm exec wrangler d1 migrations apply dev-portfolio-hub --local
pnpm build                       # 生成 dist/client
pnpm exec wrangler dev           # 打开 http://127.0.0.1:8787
```

前端热更新开发（可选）：一个终端跑 `wrangler dev`，另一个终端跑 `pnpm dev`（Vite 默认把 `/api` 代理到 8787）。

## 部署到自己的 Cloudflare 账号

1. **创建资源**（名称可自定，记得同步改 `wrangler.jsonc`）：

   ```bash
   pnpm exec wrangler d1 create dev-portfolio-hub
   pnpm exec wrangler kv namespace create dev-portfolio-hub-kv
   pnpm exec wrangler r2 bucket create dev-portfolio-hub-assets
   ```

   把返回的 `database_id`、KV `id` 填进 `wrangler.jsonc`。

2. **执行远程迁移**：

   ```bash
   pnpm exec wrangler d1 migrations apply dev-portfolio-hub --remote
   ```

3. **设置密钥**：

   ```bash
   pnpm exec wrangler secret put ADMIN_PASSWORD     # 后台密码（OAuth 未配置时的兜底登录方式）
   pnpm exec wrangler secret put JWT_SECRET
   pnpm exec wrangler secret put CF_API_TOKEN       # Cloudflare 管理模块
   pnpm exec wrangler secret put GITHUB_TOKEN       # GitHub 管理模块
   # INU 账号中心（推荐）：Client ID 写在 wrangler.jsonc vars，Secret 走 secret
   pnpm exec wrangler secret put INU_CLIENT_SECRET
   # IMU 通行证（可选）
   pnpm exec wrangler secret put IMU_CLIENT_ID
   pnpm exec wrangler secret put IMU_CLIENT_SECRET
   ```

   非密钥配置写在 `wrangler.jsonc` 的 `vars`：`CF_ACCOUNT_ID`、`GITHUB_LOGIN`、`SITE_URL`、`ADMIN_EMAILS`（管理员白名单，逗号分隔）。

4. **部署**：

   ```bash
   pnpm build
   pnpm exec wrangler deploy
   ```

   首次部署后访问 `https://dev-portfolio-hub.<你的子域>.workers.dev`。

5. **（可选）绑定自定义域名**：在 Cloudflare 控制台给 Worker 添加 Custom Domain，或使用 `routes` 配置。本项目使用 `not_found_handling = single-page-application`，并将 `/api/*`、`/rss.xml`、`/sitemap.xml`、`/robots.txt` 放进 `run_worker_first`，SPA 刷新、API 与动态订阅源都不会 404。

### 自动部署（GitHub Actions）

`.github/workflows/deploy.yml` 在 push 到 `main` 时执行迁移并 `wrangler deploy`。在仓库 **Settings → Secrets and variables → Actions** 添加：

- `CLOUDFLARE_API_TOKEN`（需要 Workers Scripts 编辑、D1 编辑、KV 编辑、R2 编辑权限）
- `CLOUDFLARE_ACCOUNT_ID`

### 环境变量一览

| 名称 | 类型 | 用途 |
| --- | --- | --- |
| `ADMIN_PASSWORD` | secret | 后台密码登录 |
| `JWT_SECRET` | secret | 会话相关随机密钥 |
| `CF_API_TOKEN` | secret | Cloudflare API v4 / GraphQL 代理 |
| `CF_ACCOUNT_ID` | var | Cloudflare 账号 ID |
| `GITHUB_TOKEN` | secret | GitHub REST / GraphQL 代理（repo 权限） |
| `GITHUB_LOGIN` | var | 要展示的 GitHub 用户名 |
| `ADMIN_EMAILS` | var | 管理员邮箱白名单（IMU 登录时校验） |
| `IMU_CLIENT_ID` / `IMU_CLIENT_SECRET` | secret | IMU 通行证 OAuth2 客户端凭据 |
| `IMU_AUTH_URL` / `IMU_TOKEN_URL` / `IMU_USERINFO_URL` | var | IMU 通行证端点 |
| `IMU_SCOPE` / `IMU_REDIRECT_URI` | var | IMU scope 与回调地址（回调默认 `${origin}/api/auth/imu/callback`） |
| `INU_CLIENT_ID` | var | INU 账号中心 OAuth 客户端 ID（公开标识，写在 `wrangler.jsonc`） |
| `INU_CLIENT_SECRET` | secret | INU 账号中心 OAuth 客户端密钥，只放 Worker secret |
| `INU_ORIGIN` / `INU_REDIRECT_URI` / `INU_SCOPES` | var | INU 端点、回调地址（默认 `${origin}/api/auth/inu/callback`）、scope |
| `INU_ALLOWED_SUBS` | var | 额外允许登录的 INU 账号编号（`sub`，逗号分隔） |
| `SITE_URL` | var | 站点对外地址 |

### INU 账号登录（推荐）

在 INU 账号中心「应用接入」创建应用，回调地址填 `https://<你的域名>/api/auth/inu/callback`；Client ID 写进 `wrangler.jsonc` 的 `vars`，Client Secret 用 `wrangler secret put INU_CLIENT_SECRET`。配好后登录页会出现「使用 INU 账号登录」。

流程：`/api/auth/inu/start` 生成 `state` + PKCE（verifier/challenge）写入 HttpOnly Cookie → 302 到 INU 授权页 → 回调 `/api/auth/inu/callback` 校验 state（一次性）→ 服务端用 code + `code_verifier`（+ `client_secret`）换 `access_token` → `/oauth/userinfo` 取 `sub`/昵称 → 白名单校验 → 销毁旧会话并签发新会话。退出登录会调用 `/oauth/revoke` 撤销令牌。

白名单：`ADMIN_EMAILS` 中的邮箱（**仅在 `email_verified === true` 时信任**）或 `INU_ALLOWED_SUBS` 中的 `sub`。两者都不命中时登录被拒绝，提示里会带出该账号的 `sub`，可加进 `INU_ALLOWED_SUBS`。scope 默认 `profile email`，`INU_SCOPES` 可加 `entitlements`（应用权益）。INU 的 `access_token` 有效期 1 小时且没有 refresh_token，只保存在 KV 会话记录里用于退出撤销，不下发到前端，也不作为本地会话有效期。

### IMU 通行证登录

在 IMU 侧把回调地址设为 `https://<你的域名>/api/auth/imu/callback`，并配置上面 5 个 IMU 变量后，登录页会出现「使用 IMU 通行证登录」。流程：`/api/auth/imu/start` 生成 state → 跳转 IMU 授权 → 回调 `/api/auth/imu/callback` 用 code 换 token → 拉取 userinfo → 校验 `ADMIN_EMAILS` 白名单 → 建会话。

> 注意：OAuth 回调属于浏览器**导航请求**。本项目已把 `/api/*` 放进 `run_worker_first`，所以回调一定进 Worker；如果改路由配置，务必保留这条，否则回调会被当成 SPA 页面返回 index.html。

## 安全设计

- 会话：随机 session id 存在 KV，HttpOnly + Secure + SameSite=Lax Cookie，可随时吊销；OAuth 登录成功后销毁旧会话再签发新 session id（防会话固定）
- INU 登录：Authorization Code + PKCE（S256），`state` 存 HttpOnly Cookie 并一次性校验；`client_secret` 只在 Worker secret；`access_token` 只存服务端 KV，不进前端/URL；白名单只信任 `email_verified` 的邮箱
- 密码：常量时间比较；后台接口统一走鉴权中间件，未登录返回 401
- CSRF：SameSite Cookie + 写操作校验 `Origin` 与 Host 一致
- 私有项目：SQL 条件过滤 + 图片访问二次校验（公开项目引用才允许匿名读）
- 上传：仅图片、≤ 5MB、UUID 文件名
- Markdown：渲染后 DOMPurify 消毒
- 审计：项目增删改、DNS 变更、配置修改均写入 `audit_logs`
- 凭据：全部在 Worker secret 中，前端不接触任何第三方 Token

## API 概览

公开：`GET /api/public/site`、`GET /api/public/projects`（支持 `q / tech / status / category / source`）、`GET /api/public/projects/:slug`（含 `related`）、`GET /api/public/changelogs`、`GET /api/assets/*`

认证：`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`、`GET /api/auth/inu/enabled`、`GET /api/auth/inu/start`、`GET /api/auth/inu/callback`、`GET /api/auth/imu/enabled`、`GET /api/auth/imu/start`、`GET /api/auth/imu/callback`

后台（均需登录）：

- `GET /api/admin/overview`、`GET /api/admin/health`、`POST /api/admin/health/links`、`GET /api/admin/export`
- `GET/POST /api/admin/projects`、`GET/PUT/DELETE /api/admin/projects/:id`、`POST /api/admin/projects/batch`
- `GET /api/admin/changelogs`、`POST /api/admin/projects/:id/changelogs`、`DELETE /api/admin/changelogs/:id`
- `GET /api/admin/assets`、`DELETE /api/admin/assets/*`、`POST /api/admin/upload`
- `GET/PUT /api/admin/settings`、`GET /api/admin/audit?limit=&offset=&action=`
- `GET /api/admin/cf/{overview,workers,pages,d1,kv,r2,zones}`、`GET/POST /api/admin/cf/zones/:zoneId/dns`、`DELETE /api/admin/cf/zones/:zoneId/dns/:recordId`
- `GET /api/admin/github/{overview,repos,contributions,orgs}`、`GET /api/admin/github/contributions/:owner/:repo/activity`、`POST /api/admin/github/import`
- `GET/PUT /api/admin/ai/config`、`GET /api/admin/ai/models`、`POST /api/admin/ai/{generate,chat}`、`GET/POST/DELETE /api/admin/ai/mcp/servers`、`POST /api/admin/ai/mcp/servers/:id/test`
- `GET/PUT /api/admin/cron/jobs`、`POST /api/admin/cron/run`、`POST /api/admin/cron/state/reset`

## 已知限制

- Cloudflare 管理模块的 DNS 功能需要 `CF_API_TOKEN` 具备 **Zone → DNS → Edit** 权限，否则接口会明确提示缺少权限
- GitHub 仅能取到近一年的逐日贡献明细（GraphQL `contributionsCollection` 的时间范围限制）
- 组织成员列表来自公开接口；角色（Owner / Member）与团队归属需给令牌补充 `read:org` 权限
- 贡献明细中的 PR / Issue 每个仓库最多取 50 条（GraphQL `first: 50`）
- 链接巡检从 Worker 发起请求，部分站点会拦截自动访问（返回 403 / 429），页面会单独标注为「可能反爬」；单次最多检测 36 个地址
- 免费版 Worker 单次调用最多 50 个子请求（fetch / KV / D1 都算）：统一 Cron 的每次触发里，内置的「链接巡检」和「Releases 同步」错开槽位各跑每 10 分钟一次（不是同一轮都跑），外部回调按「每小时某分钟」错开登记；一轮里任务太多会被 `Too many subrequests` 截断
- 统一 Cron 依赖 `triggers.crons` 里的 `*/5 * * * *`；一个 Cloudflare 账号免费版只有 5 个 Cron 触发器，本 Worker 占 1 个，其余项目走 HTTP 回调不再各占一个
- 「MC 服务器探测上报」任务（`kind: mcprobe`）用 `cloudflare:sockets` 直连 MC 服务器做 Java 版 SLP 握手（读 status JSON 后 POST 到上报地址，探测失败按 offline 上报）；只支持 Java 版、不代理其它协议
- 统一 Cron 的运行状态存 D1 表 `cron_state`（单行 JSON），不写 KV：免费版 KV 每天只有 1000 次写配额，而调度器每 5 分钟就要写状态（旧版是 `cron:state` + `cron:last-health` + `cron:last-releases` 三处 put，约 550 次/天，2026-12-31 曾写满 1020 次超限）；升级后首次运行会自动把 KV 里的 `cron:state` 迁移到 D1，之后 KV 只在改任务配置、登录会话、GitHub 缓存时写入

## License

MIT
