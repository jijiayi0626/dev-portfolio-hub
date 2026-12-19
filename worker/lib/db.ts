import type { Env } from '../env'

export async function dbAll<T = any>(env: Env, sql: string, params: any[] = []): Promise<T[]> {
  const stmt = env.DB.prepare(sql)
  const bound = params.length ? stmt.bind(...params) : stmt
  const res = await bound.all()
  return (res?.results ?? []) as T[]
}

export async function dbFirst<T = any>(env: Env, sql: string, params: any[] = []): Promise<T | null> {
  const rows = await dbAll<T>(env, sql, params)
  return rows.length ? rows[0] : null
}

export async function dbRun(env: Env, sql: string, params: any[] = []) {
  const stmt = env.DB.prepare(sql)
  const bound = params.length ? stmt.bind(...params) : stmt
  return bound.run()
}

export async function getSetting(env: Env, key: string): Promise<string> {
  const row = await dbFirst<{ value: string }>(env, 'SELECT value FROM settings WHERE key = ?', [key])
  return row?.value ?? ''
}

export async function getAllSettings(env: Env): Promise<Record<string, string>> {
  const rows = await dbAll<{ key: string; value: string }>(env, 'SELECT key, value FROM settings')
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

export async function setSetting(env: Env, key: string, value: string) {
  await dbRun(
    env,
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime(\'now\')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime(\'now\')',
    [key, value],
  )
}

export async function audit(
  env: Env,
  actor: string,
  action: string,
  targetType: string,
  targetId: string | number = '',
  detail: any = null,
) {
  try {
    await dbRun(
      env,
      'INSERT INTO audit_logs (actor, action, target_type, target_id, detail) VALUES (?, ?, ?, ?, ?)',
      [actor, action, targetType, String(targetId ?? ''), detail ? JSON.stringify(detail).slice(0, 2000) : null],
    )
  } catch {
    // 审计日志失败不能影响主流程
  }
}
