-- dev-portfolio-hub 初始表结构 + 站点设置 + 示例项目

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  summary TEXT DEFAULT '',
  description TEXT DEFAULT '',
  cover_image TEXT DEFAULT '',
  gallery TEXT DEFAULT '[]',
  demo_url TEXT DEFAULT '',
  repo_url TEXT DEFAULT '',
  tech_stack TEXT DEFAULT '[]',
  status TEXT DEFAULT 'active',
  visibility TEXT DEFAULT 'public',
  pinned INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  stars INTEGER DEFAULT 0,
  language TEXT DEFAULT '',
  last_synced_at TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS changelogs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  version TEXT DEFAULT '',
  title TEXT DEFAULT '',
  content TEXT DEFAULT '',
  released_at TEXT DEFAULT (date('now')),
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_changelogs_project ON changelogs(project_id);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT DEFAULT '',
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT DEFAULT '',
  action TEXT DEFAULT '',
  target_type TEXT DEFAULT '',
  target_id TEXT DEFAULT '',
  detail TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mcp_servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  auth_header TEXT DEFAULT '',
  auth_value TEXT DEFAULT '',
  enabled INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

-- ── 站点设置 ──
INSERT OR REPLACE INTO settings (key, value) VALUES
  ('site_name', 'Mr_jijiayi · 开源作品集'),
  ('site_tagline', '在 Cloudflare 上做点小而能用的东西'),
  ('site_bio', '喜欢用 Vue + Workers 把想法做成能用的小工具，项目都在 GitHub 上开源，这里记录它们的近况。'),
  ('site_avatar', ''),
  ('social_github', 'https://github.com/jijiayi0626'),
  ('social_email', 'mr_jijiayi@outlook.com'),
  ('social_x', ''),
  ('site_footer', 'Built with Vue 3 + Hono on Cloudflare Workers'),
  ('ai_base_url', ''),
  ('ai_model', ''),
  ('ai_api_key', '');

-- ── 示例项目（可在后台直接改或删）──
INSERT OR IGNORE INTO projects (slug, name, summary, description, demo_url, repo_url, tech_stack, status, visibility, pinned, sort_order, stars, language) VALUES
('inu-space', 'INU Space', 'INU 星际通行证与无限宇宙账户中心，一个跑在 Cloudflare 全栈上的账户系统实验。',
'## 项目简介

INU Space 是一个「星际通行证」概念的统一账户中心：注册、登录、个人资料与通行证管理都放在一个轻量前端里。

### 技术选型

- 前端：Vue 3 + Hono 同构思路，页面轻、首屏快
- 后端：Hono on Cloudflare Workers
- 存储：D1 存账户数据，KV 做会话与缓存

### 为什么做它

想验证一套完全跑在 Cloudflare 边缘上的账户体系可以有多轻：没有传统服务器、没有跨域、一次部署全部上线。',
'https://inu-space-pass.mr-jijiayi.workers.dev', 'https://github.com/jijiayi0626/inu-space', '["Vue 3","Hono","Cloudflare Workers","D1"]', 'maintaining', 'public', 1, 1, 1, 'Vue'),

('travelog-multiplatform', '旅记 · 多端', '旅记：一款覆盖 Web、Android、iOS 的多端旅行记录应用。',
'## 项目简介

旅记是一款旅行记录应用，支持记录行程、地点与照片。Web 端基于 React + Vite，移动端通过 Capacitor 打包到 Android / iOS，同时提供 PWA 版本。

### 为什么做它

旅行时的记录工具大多绑定单一平台。我想用一套代码覆盖 Web、Android、iOS，离线也能写，有网自动同步。

### 状态

核心的行程记录、地图定位与本地存储已经可用，同步服务仍在打磨。这个仓库正在被持续维护。',
'', 'https://github.com/jijiayi0626/travelog-multiplatform', '["React","Vite","TypeScript","Capacitor","PWA"]', 'active', 'public', 1, 2, 1, 'TypeScript'),

('meowportal', 'MeowPortal', '零构建的静态入口页：挂到任意域名下，自动显示当前域名、访客 IP 与端点连通性，还带随机动漫壁纸。',
'## 项目简介

MeowPortal 是一个「一套文件、多域名共用」的静态入口页：不需要构建工具，把文件丢到任意域名下就能用。

### 能做什么

- 自动识别当前域名并展示
- 展示访客 IP 与端点连通性探测结果
- 随机动漫壁纸，每次打开都不一样

### 为什么做它

手里的域名有点多，想给每个域名一个不花哨但有点意思的落地页，于是写了一个不用维护构建链的小东西。',
'https://inumc.eu.cc', 'https://github.com/jijiayi0626/MeowPortal', '["JavaScript","HTML","CSS"]', 'maintaining', 'public', 0, 3, 1, 'JavaScript'),

('codedeck', 'CodeDeck', 'AI 编程工作台：CodeMirror 编辑器、实时预览与 Responses API 代理。',
'## 项目简介

CodeDeck 是一个跑在浏览器里的 AI 编程工作台，集合了代码编辑、实时预览和模型接口代理。

### 核心能力

- **CodeMirror 编辑器**：语法高亮、快捷键，轻量不卡
- **实时预览**：右侧 iframe 即时渲染
- **Responses API 代理**：Worker 侧统一转发模型请求，前端不接触密钥

### 现状

还在早期实验阶段，主要用来验证「浏览器里写完就能看到效果」的工作流。',
'https://codedeck.mr-jijiayi.workers.dev', 'https://github.com/jijiayi0626/codedeck', '["JavaScript","CodeMirror","Cloudflare Workers"]', 'experiment', 'public', 0, 4, 0, 'JavaScript'),

('travelog-harmonyos', '旅记 · HarmonyOS', '旅记的 HarmonyOS NEXT 原生版本，基于 ArkTS / ArkUI 的 Stage 模型实现。',
'## 项目简介

这是旅记在 HarmonyOS NEXT 上的原生实现，使用 ArkTS 语言与 ArkUI 声明式布局，基于 Stage 模型组织页面与状态。

### 实现要点

- 与 Web 版本共享同一套数据字段设计，方便后续迁移
- 页面以卡片流展示行程，详情页支持照片与地点
- 目前聚焦本地记录，云端同步留给后续版本

### 为什么单独开一个仓库

HarmonyOS NEXT 的 ArkTS 与 Web 技术栈差异较大，分成独立仓库更容易针对平台特性做优化。',
'', 'https://github.com/jijiayi0626/travelog-harmonyos', '["ArkTS","ArkUI","HarmonyOS"]', 'active', 'public', 0, 5, 0, 'TypeScript'),

('flare-stack-blog', 'Flare Stack Blog', '基于 Cloudflare 生态的全栈博客 CMS。',
'## 项目简介

Flare Stack Blog 是一套跑在 Cloudflare 上的全栈博客 / CMS：文章管理、评论、图片存储都使用 Cloudflare 的原生能力。

### 技术栈

- Cloudflare Workers + D1 + KV + R2
- 现代前端框架，适配边缘渲染

### 说明

这是基于开源项目二次开发的增强版本，主要用于自己的博客场景，改动会持续合并回主线。',
'', 'https://github.com/jijiayi0626/flare-stack-blog', '["TypeScript","Cloudflare Workers","D1","R2"]', 'maintaining', 'public', 0, 6, 0, 'TypeScript');

-- ── 示例更新日志 ──
INSERT INTO changelogs (project_id, version, title, content, released_at) VALUES
(1, 'v0.3.0', '接入 D1 与 KV 会话', '新增 D1 账户表与 KV 会话存储；登录状态改为 HttpOnly Cookie，刷新页面不再掉登录。', '2026-11-12'),
(1, 'v0.2.0', '重构前端页面', '重写登录页与个人中心样式，补齐移动端适配。', '2026-10-03'),
(2, 'v1.2.0', '支持 PWA 离线访问', '加入 Service Worker 缓存，断网时仍可查看已记录的行程。', '2026-11-28'),
(2, 'v1.1.0', '接入 Capacitor 打包', 'Android 与 iOS 端改用 Capacitor 构建，统一了 Web 与原生端的路由。', '2026-10-20'),
(3, 'v1.4.0', '新增端点连通性探测', '入口页现在会并行探测多个端点并展示延迟，壁纸缓存策略也做了优化。', '2026-09-18'),
(4, 'v0.1.0', '首个可运行版本', '完成 CodeMirror 编辑器与实时预览的基础联动。', '2026-11-06');
