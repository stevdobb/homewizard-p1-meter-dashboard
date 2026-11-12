import { Hono } from 'hono'
import {
  DEFAULT_SETTINGS,
  type AgentInfo,
  type BatteriesInfo,
  type CommandItem,
  type CommandType,
  type DeviceInfo,
  type DeviceResponse,
  type DeviceUser,
  type EnergyResponse,
  type EventItem,
  type LiveResponse,
  type OverviewResponse,
  type P1Measurement,
  type PeaksResponse,
  type PowerResponse,
  type Settings,
  type SystemInfo,
} from '../../shared/types'
import type { AppEnv } from '../env'
import { requireAdmin } from '../lib/auth'
import { agentOfflineAfter, getSettings, getState, getStates, saveSettings } from '../lib/db'
import { capacitySummary, energyHistory, periodTotals } from '../lib/energy'
import { nowSec, startOfLocalDay, startOfLocalMonth, startOfLocalYear } from '../lib/time'

export const data = new Hono<AppEnv>()

type LiveState = { measurement: P1Measurement | null; agent: AgentInfo | null }

const tzOf = (env: AppEnv['Bindings']) => env.TIMEZONE || 'Europe/Brussels'

function intParam(v: string | undefined, fallback: number): number {
  const n = Number(v)
  return Number.isFinite(n) ? Math.floor(n) : fallback
}

// ---------- Live ----------

data.get('/live', async (c) => {
  const s = await getState<LiveState>(c.env.DB, 'live')
  const now = nowSec()
  const res: LiveResponse = {
    measurement: s?.value.measurement ?? null,
    agent: s?.value.agent ?? null,
    updatedAt: s?.updated_at ?? null,
    agentOnline: s ? now - s.updated_at < agentOfflineAfter(c.env) : false,
  }
  c.header('Cache-Control', 'no-store')
  return c.json(res)
})

// ---------- Overzicht ----------

data.get('/overview', async (c) => {
  const tz = tzOf(c.env)
  const now = nowSec()
  const settings = await getSettings(c.env.DB)
  const day = startOfLocalDay(now, tz)
  const yesterday = startOfLocalDay(day - 3600, tz)
  const month = startOfLocalMonth(now, tz)
  const lastMonth = startOfLocalMonth(now, tz, -1)
  const year = startOfLocalYear(now, tz)
  const future = now + 3600

  const [totals, live, first] = await Promise.all([
    periodTotals(
      c.env.DB,
      [
        { start: day, end: future },
        { start: yesterday, end: day },
        { start: month, end: future },
        { start: lastMonth, end: month },
        { start: year, end: future },
      ],
      settings,
    ),
    getState<LiveState>(c.env.DB, 'live'),
    c.env.DB.prepare('SELECT MIN(ts) AS ts FROM readings_hour').first<{ ts: number | null }>(),
  ])
  const capacity = await capacitySummary(c.env.DB, now, tz, settings, live?.value.measurement ?? null)
  const res: OverviewResponse = {
    today: totals[0],
    yesterday: totals[1],
    month: totals[2],
    lastMonth: totals[3],
    year: totals[4],
    capacity,
    firstDataAt: first?.ts ?? null,
  }
  return c.json(res)
})

// ---------- Vermogen / spanning / stroom (tijdreeks) ----------

data.get('/power', async (c) => {
  const now = nowSec()
  const to = intParam(c.req.query('to'), now)
  const from = Math.max(intParam(c.req.query('from'), to - 86400), to - 400 * 86400)
  const useMinutes = to - from <= 3 * 86400 && c.req.query('resolution') !== 'hour'
  const cols =
    'ts, power_avg, power_min, power_max, power_l1, power_l2, power_l3, voltage_l1, voltage_l2, voltage_l3, ' +
    'voltage_min, voltage_max, current_l1, current_l2, current_l3, frequency'
  const sql = useMinutes
    ? `SELECT ${cols}, avg15m FROM readings_minute WHERE ts >= ? AND ts < ? ORDER BY ts`
    : `SELECT ${cols}, avg15m_max AS avg15m FROM readings_hour WHERE ts >= ? AND ts < ? ORDER BY ts`
  const { results } = await c.env.DB.prepare(sql).bind(from, to).all<PowerResponse['points'][number]>()
  const res: PowerResponse = { resolution: useMinutes ? 'minute' : 'hour', points: results }
  return c.json(res)
})

// ---------- Energie per uur/dag/maand ----------

function energyRange(period: string | undefined, fromQ: string | undefined, toQ: string | undefined, tz: string) {
  const now = nowSec()
  const p: EnergyResponse['period'] = period === 'hour' || period === 'month' ? period : 'day'
  const defaults = {
    hour: startOfLocalDay(now, tz),
    day: startOfLocalDay(now - 29 * 86400, tz),
    month: startOfLocalMonth(now, tz, -11),
  }
  const to = intParam(toQ, now + 1)
  const from = intParam(fromQ, defaults[p])
  return { period: p, from, to }
}

data.get('/energy', async (c) => {
  const tz = tzOf(c.env)
  const { period, from, to } = energyRange(c.req.query('period'), c.req.query('from'), c.req.query('to'), tz)
  const settings = await getSettings(c.env.DB)
  return c.json(await energyHistory(c.env.DB, period, from, to, tz, settings))
})

// ---------- Capaciteitstarief ----------

data.get('/peaks', async (c) => {
  const tz = tzOf(c.env)
  const now = nowSec()
  const settings = await getSettings(c.env.DB)
  const live = await getState<LiveState>(c.env.DB, 'live')
  const summary = await capacitySummary(c.env.DB, now, tz, settings, live?.value.measurement ?? null)
  const { results } = await c.env.DB.prepare('SELECT ts, avg15m FROM readings_minute WHERE ts >= ? ORDER BY ts')
    .bind(startOfLocalDay(now, tz))
    .all<{ ts: number; avg15m: number | null }>()
  const res: PeaksResponse = { ...summary, today15m: results }
  return c.json(res)
})

// ---------- Gebeurtenissen ----------

data.get('/events', async (c) => {
  const limit = Math.min(500, Math.max(1, intParam(c.req.query('limit'), 100)))
  const type = c.req.query('type')
  const stmt = type
    ? c.env.DB.prepare('SELECT id, ts, type, detail, value FROM events WHERE type = ? ORDER BY ts DESC LIMIT ?').bind(type, limit)
    : c.env.DB.prepare('SELECT id, ts, type, detail, value FROM events ORDER BY ts DESC LIMIT ?').bind(limit)
  const { results } = await stmt.all<EventItem>()
  return c.json({ events: results })
})

// ---------- Apparaat ----------

data.get('/device', async (c) => {
  const s = await getStates(c.env.DB, ['device', 'system', 'batteries', 'users', 'live'])
  const live = s.live?.value as LiveState | undefined
  const now = nowSec()
  const m = live?.measurement
  const updated: Record<string, number> = {}
  for (const [k, v] of Object.entries(s)) updated[k] = v.updated_at
  const res: DeviceResponse = {
    device: (s.device?.value as DeviceInfo) ?? null,
    system: (s.system?.value as SystemInfo) ?? null,
    batteries: (s.batteries?.value as BatteriesInfo) ?? null,
    users: (s.users?.value as DeviceUser[]) ?? null,
    agent: live?.agent ?? null,
    agentOnline: s.live ? now - s.live.updated_at < agentOfflineAfter(c.env) : false,
    lastPushAt: s.live?.updated_at ?? null,
    updated,
    meter: m
      ? {
          meter_model: m.meter_model,
          protocol_version: m.protocol_version,
          unique_id: m.unique_id,
          timestamp: m.timestamp,
          tariff: m.tariff,
          external: m.external,
        }
      : null,
  }
  return c.json(res)
})

data.get('/telegram', async (c) => {
  const s = await getState<string>(c.env.DB, 'telegram')
  return c.json({ telegram: s?.value ?? null, updatedAt: s?.updated_at ?? null })
})

// ---------- Commando's naar de P1-meter (via de agent) ----------

function validateCommand(type: string, payload: unknown): { ok: true; payload: Record<string, unknown> | null } | { ok: false; error: string } {
  const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
  switch (type as CommandType) {
    case 'identify':
    case 'reboot':
    case 'refresh':
      return { ok: true, payload: null }
    case 'system': {
      const out: Record<string, unknown> = {}
      if ('cloud_enabled' in p) {
        if (typeof p.cloud_enabled !== 'boolean') return { ok: false, error: 'cloud_enabled moet true/false zijn' }
        out.cloud_enabled = p.cloud_enabled
      }
      if ('api_v1_enabled' in p) {
        if (typeof p.api_v1_enabled !== 'boolean') return { ok: false, error: 'api_v1_enabled moet true/false zijn' }
        out.api_v1_enabled = p.api_v1_enabled
      }
      if ('status_led_brightness_pct' in p) {
        const v = p.status_led_brightness_pct
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) {
          return { ok: false, error: 'status_led_brightness_pct moet 0–100 zijn' }
        }
        out.status_led_brightness_pct = v
      }
      return Object.keys(out).length ? { ok: true, payload: out } : { ok: false, error: 'geen instellingen opgegeven' }
    }
    case 'batteries': {
      const out: Record<string, unknown> = {}
      if ('mode' in p) {
        if (!['zero', 'to_full', 'standby', 'predictive'].includes(String(p.mode))) return { ok: false, error: 'ongeldige mode' }
        out.mode = p.mode
      }
      if ('permissions' in p) {
        const perms = p.permissions
        if (!Array.isArray(perms) || perms.some((x) => x !== 'charge_allowed' && x !== 'discharge_allowed')) {
          return { ok: false, error: 'ongeldige permissions' }
        }
        out.permissions = [...new Set(perms)]
      }
      if ('charge_to_full' in p) {
        if (typeof p.charge_to_full !== 'boolean') return { ok: false, error: 'charge_to_full moet true/false zijn' }
        out.charge_to_full = p.charge_to_full
      }
      if (out.mode === 'to_full' && 'permissions' in out) {
        return { ok: false, error: 'mode to_full en permissions kunnen niet samen' }
      }
      return Object.keys(out).length ? { ok: true, payload: out } : { ok: false, error: 'geen instellingen opgegeven' }
    }
    default:
      return { ok: false, error: 'onbekend commando' }
  }
}

data.post('/commands', requireAdmin, async (c) => {
  const body = await c.req.json<{ type?: string; payload?: unknown }>().catch(() => null)
  const v = validateCommand(String(body?.type ?? ''), body?.payload)
  if (!v.ok) return c.json({ error: v.error }, 400)
  const now = nowSec()
  const row = await c.env.DB.prepare(
    'INSERT INTO commands (type, payload, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
  )
    .bind(body!.type, v.payload ? JSON.stringify(v.payload) : null, 'pending', c.get('user').username, now, now)
    .first<{ id: number }>()
  return c.json({ id: row?.id }, 201)
})

type CommandRow = Omit<CommandItem, 'payload' | 'result'> & { payload: string | null; result: string | null }
const parseCommand = (r: CommandRow): CommandItem => ({
  ...r,
  payload: r.payload ? JSON.parse(r.payload) : null,
  result: r.result ? JSON.parse(r.result) : null,
})

data.get('/commands', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM commands ORDER BY id DESC LIMIT 20').all<CommandRow>()
  return c.json({ commands: results.map(parseCommand) })
})

data.get('/commands/:id', async (c) => {
  const r = await c.env.DB.prepare('SELECT * FROM commands WHERE id = ?').bind(Number(c.req.param('id'))).first<CommandRow>()
  if (!r) return c.json({ error: 'not found' }, 404)
  return c.json(parseCommand(r))
})

// ---------- Instellingen ----------

data.get('/settings', async (c) => c.json(await getSettings(c.env.DB)))

data.put('/settings', requireAdmin, async (c) => {
  const body = await c.req.json<Partial<Settings>>().catch(() => null)
  if (!body) return c.json({ error: 'invalid body' }, 400)
  const current = await getSettings(c.env.DB)
  const next: Settings = { ...current }
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (!(key in body)) continue
    const v = body[key]
    if (typeof DEFAULT_SETTINGS[key] === 'number') {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100_000) {
        return c.json({ error: `Ongeldige waarde voor ${key}` }, 400)
      }
      ;(next as unknown as Record<string, unknown>)[key] = v
    } else {
      if (typeof v !== 'string' || v.length > 24) return c.json({ error: `Ongeldige waarde voor ${key}` }, 400)
      ;(next as unknown as Record<string, unknown>)[key] = v.trim()
    }
  }
  next.minuteRetentionDays = Math.min(400, Math.max(3, Math.round(next.minuteRetentionDays)))
  await saveSettings(c.env.DB, next)
  return c.json(next)
})

// ---------- CSV-export ----------

function csv(rows: Record<string, unknown>[], columns: string[]): string {
  const esc = (v: unknown) => {
    if (v == null) return ''
    const s = String(v)
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.join(','), ...rows.map((r) => columns.map((k) => esc(r[k])).join(','))].join('\n')
}

data.get('/export', async (c) => {
  const tz = tzOf(c.env)
  const type = c.req.query('type') === 'power' ? 'power' : 'energy'
  let body: string
  let name: string
  if (type === 'energy') {
    const { period, from, to } = energyRange(c.req.query('period'), c.req.query('from'), c.req.query('to'), tz)
    const res = await energyHistory(c.env.DB, period, from, to, tz, await getSettings(c.env.DB))
    const rows = res.buckets.map((b) => ({ ...b, iso: new Date(b.ts * 1000).toISOString() }))
    body = csv(rows, [
      'key', 'iso', 'import_kwh', 'export_kwh', 'import_t1', 'import_t2', 'import_t3', 'import_t4',
      'export_t1', 'export_t2', 'export_t3', 'export_t4', 'gas_m3', 'water_m3', 'power_avg', 'power_max', 'peak15m_w', 'cost',
    ])
    name = `energie-${period}`
  } else {
    const now = nowSec()
    const to = intParam(c.req.query('to'), now)
    const from = Math.max(intParam(c.req.query('from'), to - 86400), to - 35 * 86400)
    const { results } = await c.env.DB.prepare('SELECT * FROM readings_minute WHERE ts >= ? AND ts < ? ORDER BY ts')
      .bind(from, to)
      .all<Record<string, unknown>>()
    const rows = results.map((r) => ({ ...r, iso: new Date(Number(r.ts) * 1000).toISOString() }))
    body = csv(rows, rows.length ? ['iso', ...Object.keys(results[0])] : ['iso'])
    name = 'minuutdata'
  }
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  })
})
