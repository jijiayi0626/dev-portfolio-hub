# 功能设计说明

这份文档说明站点这一轮针对**项目来源**、**分类体系**与**内容维护**做的功能设计：为什么这样划分、字段怎么落地、前后台各自的交互，以及后续还可以补什么。视觉上沿用现有的编辑排版风格（暖中性底色、单一朱红强调色、6–12px 克制圆角、1px 细线与轻阴影分层），不引入新的视觉语言。

## 1. 背景：先分清「原创」和「Fork 二开」

站内 30 个项目里，有一批是 fork 别人的开源项目后二次开发的。如果不做区分，访客会误以为全部是从零写的，既不诚实，也掩盖了「在原项目上改了什么」的价值。因此设计两个字段：

| 字段 | 含义 | 前台表现 |
| --- | --- | --- |
| `upstream_repo` | 上游仓库 URL，留空即原创 | 卡片显示 `Fork` 徽章；详情页显示「本项目 Fork 自 owner/repo，在其基础上二次开发」+ 上游仓库按钮；右栏「项目来源」写 Fork 二开 |
| `category` | 项目分类 key，可留空 | 卡片底部、详情页右栏、首页筛选、后台列表与批量修改都使用同一套分类 |

判定规则很简单：**有 `upstream_repo` 就是 Fork，否则为原创**。不额外存 `is_fork` 布尔值，避免两个字段不同步。

### 已识别的 Fork 项目（10 个）

| 站点项目 | 是否公开 | 上游仓库 | 说明 |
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

其余 20 个（含 4 个私有）为原创项目。首页第四栏统计按公开项目计算，目前为 **原创 14 / Fork 二开 7**。

## 2. 分类体系

用 6 个粒度适中的分类，既能筛选又不至于每类只有一两个项目：

| key | 名称 | 包含的项目（示例） |
| --- | --- | --- |
| `app` | 应用与工具 | INU Space、旅记、MeowPortal、CodeDeck、云盘、Cloud Mail、AcoFork Forum |
| `infra` | 云与基础设施 | cf-ip-optimizer、OpenListNext、Umami、EdgeTunnel |
| `media` | 影音与内容 | MoonTVPlus、Danmu API、Cf-tmdb、NeriPlayer、TV 直播源 |
| `ai` | AI 与自动化 | CodeDeck、Nova AI、RP-Hub、每日签到控制台 |
| `site` | 站点与博客 | Dev Portfolio Hub、Westworld 官网、博客、Flare Stack Blog、SVAF |
| `lab` | 实验与学习 | 留给后续的实验性小项目 |

分类是单值字段（一个项目只归一类），避免多标签带来的筛选歧义；技术栈仍由 `tech_stack` 数组承担。后台可单个修改，也可勾选后批量设置（含「未分类」）。

## 3. 前台功能

### 3.1 首页

- **统计栏**从 3 栏扩为 4 栏：公开展示、原创项目、Fork 二开、累计 Star。移动端自动排成 2×2。
- **筛选分两行**：第一行是状态标签 + 搜索；第二行是分类下拉 + 来源分段开关（全部 / 原创 / Fork 二开，带实时数量）。来源选 Fork 时下方给一行解释，避免第一次来的访客看不懂。所有条件组合生效，右上角「清空筛选」一次复位。
- **项目卡片**：标题后显示 `Fork` 小徽章（悬停提示上游 owner/repo），底部信息行在大屏补充分类名。徽章样式与其他标签一致，不抢标题的视觉重心。

### 3.2 详情页

- 顶部信息行显示 `Fork 自 owner/repo`；标题下方一条细边框提示条说明二次开发关系并链接上游。
- 操作按钮按来源调整：原创显示「开源仓库」；Fork 项目显示「我的 Fork」+「上游仓库」。
- 右栏信息表新增「项目来源」（原创 / Fork 二开）与「分类」两行。
- **相关项目**（最多 3 个）：按「同分类 +2 分、每个共享技术栈 +1 分」打分取前 3，没有命中则不显示该区块。分数只在 Worker 侧算，前端只拿结果。

### 3.3 更新动态（`/updates`）

新增公开页，按年份分组倒序展示所有公开项目的更新日志：左侧日期与版本号，右侧项目名（可跳详情）+ 标题 + Markdown 正文；正文超过 120 字折叠为 3 行，可展开全文；底部「加载更早的动态」分页。入口放在顶部导航「动态」，同时加入 sitemap 与 RSS 引导。

## 4. 后台功能

### 4.1 项目编辑与列表

- 编辑页「发布设置」新增**项目分类**下拉；「链接与技术栈」新增**Fork 上游仓库**输入框（留空即原创），带一句说明。
- 项目列表新增来源、分类两个筛选；名称旁显示 `Fork` 徽章，slug 行后显示分类；批量操作条新增「改分类」。
- GitHub 批量导入时，若仓库本身是 fork，自动把 `repo.parent.html_url` 写入 `upstream_repo`，以后新导入的 fork 不需要手动标。

### 4.2 项目巡检（`/admin/health`）

目的：把「哪些项目信息不全」变成一张可执行的清单，而不是靠人工逐个翻。

**完整性规则**（只针对公开项目）：

| 规则 | 级别 | 判定 |
| --- | --- | --- |
| 缺少封面图 | 建议完善 | `cover_image` 为空 |
| 简介过短 | 建议完善 | `summary` 少于 10 字 |
| 缺少详细介绍 | 建议完善 | `description` 少于 60 字 |
| 未填写技术栈 | 建议完善 | `tech_stack` 为空 |
| 缺少仓库链接 | 可选 | `repo_url` 为空 |
| 缺少在线地址 | 可选 | `demo_url` 为空 |
| 没有更新日志 | 可选 | 该项目无任何 changelog |

每个项目按问题扣分（建议项 10 分、可选项 3 分），得到 0–100 的完整度；页面展示平均分、待完善/可选数量、按问题分组的项目跳转链接，以及右侧按分数升序的逐项目列表。

**链接可达性检测**：点击「检查链接可达性」后，Worker 对公开项目的 `demo_url` 与 `repo_url` 发起 GET 请求（跟随跳转、8 秒超时、并发 4、最多 36 个地址），返回 HTTP 状态与耗时。异常项排在表格最前；403/429 单独标注「可能反爬」而不是直接判死。说明：检测从 Cloudflare Worker 发起，部分站点会按 UA/IP 拦截自动访问，结果仅供参考，所以页面明确写出了这一点。当前实测检出 2 个 404 的演示地址（Danmu API、OpenListNext 的 workers.dev 域名），方便后续处理。

### 4.3 数据备份导出

站点设置页新增「数据备份」卡片：调用 `GET /api/admin/export` 下载 `dev-portfolio-backup-YYYYMMDD.json`，包含全部项目（含 `upstream_repo`、`category`、技术栈、画廊）及其更新日志、站点与社交设置；**不导出** AI API Key 与 MCP 认证信息。导出动作写审计日志。

## 5. 接口与数据变更

- 迁移 `migrations/0002_project_meta.sql`：`projects` 增加 `upstream_repo`、`category`，并按 slug 回填已知 Fork 上游与分类。
- 公开接口：
  - `GET /api/public/projects` 支持 `category`、`source=original|fork` 查询，返回 `upstream_repo`、`category`
  - `GET /api/public/projects/:slug` 新增 `related`（相关项目）
  - `GET /api/public/changelogs?limit=&offset=` 公开更新动态
- 后台接口：
  - `POST /api/admin/projects/batch` 新增 `action=category`
  - `GET /api/admin/health`、`POST /api/admin/health/links`
  - `GET /api/admin/export`
  - `GET /api/admin/overview` 增加 `stats.fork`
- 共享常量放在 `worker/lib/meta.ts` 与 `src/lib/format.ts`，两边 key 保持一致。

## 6. 视觉与交互约束

沿用并补充现有约定：

- 新增界面只用既有令牌（`--bg / --surface / --surface-2 / --border / --text / --muted / --accent`），不引入新颜色；Fork 徽章与分类标签都用中性 `surface-2` 底，只有状态点使用语义色。
- 新增控件圆角与既有层级一致：卡片 12px、下拉/按钮/分段容器 8px、标签与徽章 6px。
- 巡检页的分组列表、链接结果表格沿用后台现有「卡片 + 表头 + 细线分隔」结构；得分条只在巡检页用语义色（绿 / 琥珀 / 红）。
- 主题切换：切换瞬间给 `<html>` 加 `.theme-switching`，屏蔽所有 transition、animation 与 `backdrop-filter`，整页一次重绘后恢复，解决此前切换深浅色时整页卡顿的问题（实测切换两帧约 22–39ms，无 long task）。

## 7. 后续可做（尚未实现）

| 优先级 | 功能 | 理由 |
| --- | --- | --- |
| 高 | 定时巡检（Cron Trigger 每周跑一次链接检测并写 KV，异常才提醒） | 巡检现在需要手动点，定时后可以及时发现演示站挂掉 |
| 中 | 导入 JSON 恢复备份 | 目前只有导出；导入需要处理 slug 冲突与合并策略，单独设计更稳妥 |
| 中 | 项目草稿状态 | 写一半的项目现在只能设为私有，草稿可以让「私有」保持真正的私密用途 |
| 低 | 项目访问统计 | 需要引入 Analytics Engine 或自建计数，当前站点流量不大，收益有限 |
| 低 | 更新动态按项目订阅过滤 | RSS 已支持全站订阅，按项目过滤可以在项目多起来后再加 |
