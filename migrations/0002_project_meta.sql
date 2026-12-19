-- 项目来源（原创 / Fork 自上游）与项目分类

ALTER TABLE projects ADD COLUMN upstream_repo TEXT DEFAULT '';
ALTER TABLE projects ADD COLUMN category TEXT DEFAULT '';

-- 按 slug 回填已知 Fork 项目的上游仓库
UPDATE projects SET upstream_repo = 'https://github.com/du2333/flare-stack-blog' WHERE slug = 'flare-stack-blog' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/maillab/cloud-mail' WHERE slug = 'cloud-mail' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/mtvpls/MoonTVPlus' WHERE slug = 'moontvplus' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/huangxd-/danmu_api' WHERE slug = 'danmu-api' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/Oheyu99/tmdb' WHERE slug = 'tmdb' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/Polonium-salts/openlistnext' WHERE slug = 'openlistnext' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/cwuom/NeriPlayer' WHERE slug = 'neriplayer' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/umami-software/umami' WHERE slug = 'umami' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/Kemeow0815/svaf' WHERE slug = 'svaf' AND upstream_repo = '';
UPDATE projects SET upstream_repo = 'https://github.com/imysen/EasyMoments' WHERE slug = 'acofork-forum-backend' AND upstream_repo = '';

-- 回填项目分类：app 应用与工具 / infra 云与基础设施 / media 影音与内容 / ai AI 与自动化 / site 站点与博客 / lab 实验与学习
UPDATE projects SET category = 'app' WHERE slug IN ('inu-space', 'travelog-multiplatform', 'meowportal', 'travelog-harmonyos', 'xiaoyiy626-api', 'cube-extraction', 'formation-grid', 'r2-cloud-drive', 'cloud-mail', 'acofork-forum-backend') AND category = '';
UPDATE projects SET category = 'infra' WHERE slug IN ('cf-ip-optimizer', 'openlistnext', 'umami', 'edgetunnel') AND category = '';
UPDATE projects SET category = 'media' WHERE slug IN ('moontvplus', 'danmu-api', 'tmdb', 'neriplayer', 'tvzhibo1080p', 'neriplayer-backup') AND category = '';
UPDATE projects SET category = 'ai' WHERE slug IN ('codedeck', 'nova-ai', 'rp-hub', 'workbuddy-trae-checkin') AND category = '';
UPDATE projects SET category = 'site' WHERE slug IN ('flare-stack-blog', 'westworld-mc-next', 'dev-portfolio-hub', 'my-blog', 'svaf', 'jijiayi0626-2025') AND category = '';
