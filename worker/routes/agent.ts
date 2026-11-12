import { Hono } from 'hono'
import type {
  AgentCommand,
  AgentPushPayload,
  AgentPushResponse,
  MinuteSample,
  P1Measurement,
} from '../../shared/types'
import type { AppEnv } from '../env'
import { requireAgent } from '../lib/auth'
import { getSettings, getStates, setStateStmt } from '../lib/db'
import { localDay, localMonth, monthOfMeterTimestamp, nowSec } from '../lib/time'

export const agent = new Hono<AppEnv>()

agent.use('*', requireAgent)

const MINUTE_FIELDS = [
  'n', 'power_avg', 'power_min', 'power_max', 'power_l1', 'power_l2', 'power_l3',
  'voltage_l1', 'voltage_l2', 'voltage_l3', 'voltage_min', 'voltage_max',
  'current_l1', 'current_l2', 'current_l3', 'frequency', 'avg15m',
  'monthly_peak_w', 'monthly_peak_ts',
  'import_kwh', 'export_kwh', 'import_t1', 'import_t2', 'import_t3', 'import_t4',
  'export_t1', 'export_t2', 'export_t3', 'export_t4', 'gas_m3', 'water_m3', 'tariff',
] as const satisfies readonly (keyof MinuteSample)[]

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function sanitizeMinute(m: MinuteSample): MinuteSample | null {
  if (!m || typeof m.ts !== 'number' || !Number.isInteger(m.ts) || m.ts % 60 !== 0) return null
  const out: Record<string, unknown> = { ts: m.ts }
  for (const f of MINUTE_FIELDS) {
    if (f === 'monthly_peak_ts') {
      const v = m[f]
      out[f] = typeof v === 'string' && v.length <= 32 ? v : null
    } else {
      out[f] = num(m[f])
    }
  }
  out.n = Math.max(1, Math.round((out.n as number | null) ?? 1))
  return out as unknown as MinuteSample
}

const HOUR_SQL = `
INSERT OR REPLACE INTO readings_hour (
  ts, local_day, local_month, n,
  power_avg, power_min, power_max, power_l1, power_l2, power_l3,
  voltage_l1, voltage_l2, voltage_l3, voltage_min, voltage_max,
  current_l1, current_l2, current_l3, frequency, avg15m_max,
  monthly_peak_w, monthly_peak_ts,
  import_kwh, export_kwh, import_t1, import_t2, import_t3, import_t4,
  export_t1, export_t2, export_t3, export_t4, gas_m3, water_m3
)
SELECT ?1, ?2, ?3, SUM(n),
  SUM(power_avg * n) / SUM(CASE WHEN power_avg IS NOT NULL THEN n END), MIN(power_min), MAX(power_max),
  AVG(power_l1), AVG(power_l2), AVG(power_l3),
  AVG(voltage_l1), AVG(voltage_l2), AVG(voltage_l3), MIN(voltage_min), MAX(voltage_max),
  AVG(current_l1), AVG(current_l2), AVG(current_l3), AVG(frequency), MAX(avg15m),
  (SELECT monthly_peak_w FROM readings_minute WHERE ts >= ?1 AND ts < ?4 AND monthly_peak_w IS NOT NULL ORDER BY ts DESC LIMIT 1),
  (SELECT monthly_peak_ts FROM readings_minute WHERE ts >= ?1 AND ts < ?4 AND monthly_peak_w IS NOT NULL ORDER BY ts DESC LIMIT 1),
  MAX(import_kwh), MAX(export_kwh), MAX(import_t1), MAX(import_t2), MAX(import_t3), MAX(import_t4),
  MAX(export_t1), MAX(export_t2), MAX(export_t3), MAX(export_t4), MAX(gas_m3), MAX(water_m3)
FROM readings_minute WHERE ts >= ?1 AND ts < ?4
HAVING COUNT(*) > 0`

const COUNTER_EVENTS: { key: keyof P1Measurement; type: string; label: string }[] = [
  { key: 'voltage_sag_l1_count', type: 'voltage_sag', label: 'Spanningsdip op L1' },
  { key: 'voltage_sag_l2_count', type: 'voltage_sag', label: 'Spanningsdip op L2' },
  { key: 'voltage_sag_l3_count', type: 'voltage_sag', label: 'Spanningsdip op L3' },
  { key: 'voltage_swell_l1_count', type: 'voltage_swell', label: 'Spanningspiek op L1' },
  { key: 'voltage_swell_l2_count', type: 'voltage_swell', label: 'Spanningspiek op L2' },
  { key: 'voltage_swell_l3_count', type: 'voltage_swell', label: 'Spanningspiek op L3' },
  { key: 'any_power_fail_count', type: 'power_fail', label: 'Stroomonderbreking' },
  { key: 'long_power_fail_count', type: 'long_power_fail', label: 'Lange stroomonderbreking' },
]

/** Maandpiek kan binnen een maand enkel stijgen → alleen schrijven als de nieuwe waarde hoger is. */
function peakUpsert(db: D1Database, month: string, w: number, ts: string | null, now: number) {
  return db
    .prepare(
      'INSERT INTO monthly_peaks (month, peak_w, peak_ts, updated_at) VALUES (?, ?, ?, ?) ' +
        'ON CONFLICT(month) DO UPDATE SET peak_w = excluded.peak_w, peak_ts = excluded.peak_ts, updated_at = excluded.updated_at ' +
        'WHERE excluded.peak_w > monthly_peaks.peak_w',
    )
    .bind(month, w, ts, now)
}

agent.post('/push', async (c) => {
  const body = await c.req.json<AgentPushPayload>().catch(() => null)
  if (!body || typeof body !== 'object' || !body.agent) return c.json({ error: 'invalid payload' }, 400)

  const db = c.env.DB
  const tz = c.env.TIMEZONE || 'Europe/Brussels'
  const now = nowSec()
  const stmts: D1PreparedStatement[] = []

  const prevStates = await getStates(db, ['live', 'agent_status'])
  const prev = (prevStates.live?.value as { measurement?: P1Measurement } | undefined)?.measurement

  // Agent was offline gemarkeerd door de cron → terug online.
  if ((prevStates.agent_status?.value as { offline?: boolean } | undefined)?.offline) {
    stmts.push(db.prepare("DELETE FROM state WHERE key = 'agent_status'"))
    stmts.push(
      db.prepare('INSERT INTO events (ts, type, detail, value) VALUES (?, ?, ?, NULL)').bind(now, 'agent_online', 'Agent is opnieuw verbonden'),
    )
  }

  const m = body.measurement
  if (m && typeof m === 'object') {
    // Gebeurtenissen detecteren op basis van tellers die stijgen.
    if (prev) {
      for (const ev of COUNTER_EVENTS) {
        const a = prev[ev.key]
        const b = m[ev.key]
        if (typeof a === 'number' && typeof b === 'number' && b > a) {
          stmts.push(
            db.prepare('INSERT INTO events (ts, type, detail, value) VALUES (?, ?, ?, ?)').bind(now, ev.type, ev.label, b),
          )
        }
      }
      if (
        typeof m.monthly_power_peak_w === 'number' &&
        typeof prev.monthly_power_peak_w === 'number' &&
        m.monthly_power_peak_w > prev.monthly_power_peak_w &&
        monthOfMeterTimestamp(m.monthly_power_peak_timestamp) === monthOfMeterTimestamp(prev.monthly_power_peak_timestamp)
      ) {
        stmts.push(
          db.prepare('INSERT INTO events (ts, type, detail, value) VALUES (?, ?, ?, ?)').bind(
            now,
            'capacity_peak',
            `Nieuwe maandpiek: ${(m.monthly_power_peak_w / 1000).toFixed(2)} kW`,
            m.monthly_power_peak_w,
          ),
        )
      }
    }
    // Maandpiek bijhouden (capaciteitstarief)
    const peakMonth = monthOfMeterTimestamp(m.monthly_power_peak_timestamp)
    if (
      typeof m.monthly_power_peak_w === 'number' &&
      peakMonth &&
      (m.monthly_power_peak_w !== prev?.monthly_power_peak_w || m.monthly_power_peak_timestamp !== prev?.monthly_power_peak_timestamp)
    ) {
      stmts.push(peakUpsert(db, peakMonth, m.monthly_power_peak_w, m.monthly_power_peak_timestamp ?? null, now))
    }
  }
  stmts.push(setStateStmt(db, 'live', { measurement: m ?? prev ?? null, agent: body.agent }, now))

  if (body.device) stmts.push(setStateStmt(db, 'device', body.device, now))
  if (body.system) stmts.push(setStateStmt(db, 'system', body.system, now))
  if (body.batteries) stmts.push(setStateStmt(db, 'batteries', body.batteries, now))
  if (Array.isArray(body.users)) stmts.push(setStateStmt(db, 'users', body.users, now))
  if (typeof body.telegram === 'string' && body.telegram.length < 16_000) {
    stmts.push(setStateStmt(db, 'telegram', body.telegram, now))
  }

  // Minuutdata + herberekening van de betrokken uren
  let accepted = 0
  if (Array.isArray(body.minutes) && body.minutes.length > 0) {
    const settings = await getSettings(db)
    const minTs = now - Math.max(2, settings.minuteRetentionDays - 1) * 86400
    const hours = new Set<number>()
    for (const raw of body.minutes.slice(0, 1500)) {
      const s = sanitizeMinute(raw)
      if (!s || s.ts < minTs || s.ts > now + 120) continue
      const cols = ['ts', ...MINUTE_FIELDS]
      stmts.push(
        db
          .prepare(`INSERT OR REPLACE INTO readings_minute (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
          .bind(...cols.map((k) => (s as unknown as Record<string, unknown>)[k] ?? null)),
      )
      hours.add(s.ts - (s.ts % 3600))
      accepted++
    }
    for (const h of hours) {
      stmts.push(db.prepare(HOUR_SQL).bind(h, localDay(h, tz), localMonth(h, tz), h + 3600))
    }
    // Maandpieken uit minuutdata (belangrijk voor gebufferde/backfill-data). Alleen schrijven als de piek stijgt.
    const peaks = new Map<string, { w: number; ts: string | null }>()
    for (const raw of body.minutes) {
      const month = monthOfMeterTimestamp(raw?.monthly_peak_ts)
      const w = num(raw?.monthly_peak_w)
      if (!month || w == null) continue
      const cur = peaks.get(month)
      if (!cur || w > cur.w) peaks.set(month, { w, ts: raw.monthly_peak_ts })
    }
    for (const [month, p] of peaks) stmts.push(peakUpsert(db, month, p.w, p.ts, now))
  }

  // Resultaten van uitgevoerde commando's
  for (const r of body.commandResults ?? []) {
    if (typeof r?.id !== 'number') continue
    stmts.push(
      db
        .prepare('UPDATE commands SET status = ?, result = ?, updated_at = ? WHERE id = ?')
        .bind(r.ok ? 'done' : 'error', JSON.stringify(r.ok ? (r.result ?? null) : (r.error ?? 'onbekende fout')), now, r.id),
    )
  }

  // D1 batch = één transactie. Grote backfills in stukken om binnen de limieten te blijven.
  for (let i = 0; i < stmts.length; i += 400) {
    await db.batch(stmts.slice(i, i + 400))
  }

  // Openstaande commando's ophalen en als 'sent' markeren
  const { results } = await db
    .prepare("SELECT id, type, payload FROM commands WHERE status = 'pending' ORDER BY id LIMIT 10")
    .all<{ id: number; type: AgentCommand['type']; payload: string | null }>()
  const commands: AgentCommand[] = results.map((r) => ({
    id: r.id,
    type: r.type,
    payload: r.payload ? (JSON.parse(r.payload) as Record<string, unknown>) : null,
  }))
  if (commands.length) {
    await db.batch(
      commands.map((cmd) => db.prepare("UPDATE commands SET status = 'sent', updated_at = ? WHERE id = ?").bind(now, cmd.id)),
    )
  }

  const res: AgentPushResponse = { ok: true, acceptedMinutes: accepted, commands }
  return c.json(res)
})
