import { DEFAULT_SETTINGS, type Settings } from '../../shared/types'

export interface StateRow<T> {
  value: T
  updated_at: number
}

export async function getState<T>(db: D1Database, key: string): Promise<StateRow<T> | null> {
  const row = await db
    .prepare('SELECT value, updated_at FROM state WHERE key = ?')
    .bind(key)
    .first<{ value: string; updated_at: number }>()
  if (!row) return null
  return { value: JSON.parse(row.value) as T, updated_at: row.updated_at }
}

export async function getStates(db: D1Database, keys: string[]): Promise<Record<string, StateRow<unknown>>> {
  const placeholders = keys.map(() => '?').join(',')
  const { results } = await db
    .prepare(`SELECT key, value, updated_at FROM state WHERE key IN (${placeholders})`)
    .bind(...keys)
    .all<{ key: string; value: string; updated_at: number }>()
  const out: Record<string, StateRow<unknown>> = {}
  for (const r of results) out[r.key] = { value: JSON.parse(r.value), updated_at: r.updated_at }
  return out
}

export function setStateStmt(db: D1Database, key: string, value: unknown, now: number): D1PreparedStatement {
  return db
    .prepare(
      'INSERT INTO state (key, value, updated_at) VALUES (?, ?, ?) ' +
        'ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    )
    .bind(key, JSON.stringify(value), now)
}

export async function getSettings(db: D1Database): Promise<Settings> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'app'").first<{ value: string }>()
  if (!row) return { ...DEFAULT_SETTINGS }
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(row.value) as Partial<Settings>) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export async function saveSettings(db: D1Database, s: Settings): Promise<void> {
  await db
    .prepare("INSERT INTO settings (key, value) VALUES ('app', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(JSON.stringify(s))
    .run()
}

export function agentOfflineAfter(env: { AGENT_OFFLINE_AFTER_S?: string }): number {
  const n = Number(env.AGENT_OFFLINE_AFTER_S)
  return Number.isFinite(n) && n > 0 ? n : 120
}
