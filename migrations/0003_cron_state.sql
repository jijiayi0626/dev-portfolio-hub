-- Cron 调度运行状态：从 KV 搬到 D1
-- 免费版 KV 每天只有 1000 次写配额，而调度器每 5 分钟就要写一次状态（cron:state），
-- 加上原来的 cron:last-health / cron:last-releases 两个缓存，一天要写 ~550 次。
-- 搬进 D1 后这条链路上的 KV 写入归零（D1 免费版每天 10 万行写，288 行/天可忽略）。

CREATE TABLE IF NOT EXISTS cron_state (
  id TEXT PRIMARY KEY,          -- 固定为 'state'
  value TEXT NOT NULL,          -- JSON: { [jobId]: JobState }
  updated_at TEXT DEFAULT (datetime('now'))
);
