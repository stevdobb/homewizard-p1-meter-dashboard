import type {
  CapacitySummary,
  EnergyBucket,
  EnergyResponse,
  MonthPeak,
  PeriodTotals,
  Settings,
} from '../../shared/types'
import { localDay, localMonth, localParts, startOfLocalDay, startOfLocalMonth, zonedToUnix } from './time'

export const COUNTERS = [
  'import_kwh', 'export_kwh',
  'import_t1', 'import_t2', 'import_t3', 'import_t4',
  'export_t1', 'export_t2', 'export_t3', 'export_t4',
  'gas_m3', 'water_m3',
] as const
export type Counter = (typeof COUNTERS)[number]
type CounterValues = Record<Counter, number | null>

const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d

function delta(cur: number | null | undefined, base: number | null | undefined): number | null {
  if (cur == null || base == null) return null
  const d = cur - base
  // Negatieve delta = meter vervangen/teller gereset → niet betrouwbaar
  return d < -0.0005 ? null : round(Math.max(0, d))
}

export function costOf(d: Partial<CounterValues>, s: Settings): number | null {
  const anyValue = COUNTERS.some((k) => d[k] != null)
  if (!anyValue) return null
  const hasImportSplit = [d.import_t1, d.import_t2, d.import_t3, d.import_t4].some((v) => v != null)
  const hasExportSplit = [d.export_t1, d.export_t2, d.export_t3, d.export_t4].some((v) => v != null)
  const imp = hasImportSplit
    ? (d.import_t1 ?? 0) * s.priceImportT1 + (d.import_t2 ?? 0) * s.priceImportT2 +
      (d.import_t3 ?? 0) * s.priceImportT1 + (d.import_t4 ?? 0) * s.priceImportT2
    : (d.import_kwh ?? 0) * s.priceImportT1
  const exp = hasExportSplit
    ? (d.export_t1 ?? 0) * s.priceExportT1 + (d.export_t2 ?? 0) * s.priceExportT2 +
      (d.export_t3 ?? 0) * s.priceExportT1 + (d.export_t4 ?? 0) * s.priceExportT2
    : (d.export_kwh ?? 0) * s.priceExportT1
  const total = imp - exp + (d.gas_m3 ?? 0) * s.priceGas + (d.water_m3 ?? 0) * s.priceWater
  return round(total, 2)
}

/** Vult import_kwh/export_kwh aan uit de tarieven als de meter geen totaal levert. */
function fillTotals(d: CounterValues): CounterValues {
  if (d.import_kwh == null && [d.import_t1, d.import_t2, d.import_t3, d.import_t4].some((v) => v != null)) {
    d.import_kwh = round((d.import_t1 ?? 0) + (d.import_t2 ?? 0) + (d.import_t3 ?? 0) + (d.import_t4 ?? 0))
  }
  if (d.export_kwh == null && [d.export_t1, d.export_t2, d.export_t3, d.export_t4].some((v) => v != null)) {
    d.export_kwh = round((d.export_t1 ?? 0) + (d.export_t2 ?? 0) + (d.export_t3 ?? 0) + (d.export_t4 ?? 0))
  }
  return d
}

// ---------- Periodetotalen (met slechts enkele 1-rij-lookups → zuinig met D1-leesquota) ----------

type HourRow = Record<Counter, number | null> & { ts: number }

const SEL = `SELECT ts, ${COUNTERS.join(', ')} FROM readings_hour`

export async function periodTotals(
  db: D1Database,
  periods: { start: number; end: number }[],
  settings: Settings,
): Promise<PeriodTotals[]> {
  const stmts: D1PreparedStatement[] = []
  for (const p of periods) {
    stmts.push(db.prepare(`${SEL} WHERE ts < ? ORDER BY ts DESC LIMIT 1`).bind(p.end))
    stmts.push(db.prepare(`${SEL} WHERE ts < ? ORDER BY ts DESC LIMIT 1`).bind(p.start))
    stmts.push(db.prepare(`${SEL} WHERE ts >= ? ORDER BY ts ASC LIMIT 1`).bind(p.start))
  }
  const res = await db.batch<HourRow>(stmts)
  return periods.map((p, i) => {
    const end = res[i * 3].results[0]
    const before = res[i * 3 + 1].results[0]
    const first = res[i * 3 + 2].results[0]
    const empty: PeriodTotals = {
      import_kwh: null, export_kwh: null, import_t1: null, import_t2: null,
      export_t1: null, export_t2: null, gas_m3: null, water_m3: null, cost: null,
    }
    if (!end || end.ts < p.start) return empty
    const base = before ?? first
    const d = {} as CounterValues
    for (const k of COUNTERS) d[k] = delta(end[k], base?.[k])
    fillTotals(d)
    return {
      import_kwh: d.import_kwh,
      export_kwh: d.export_kwh,
      import_t1: d.import_t1,
      import_t2: d.import_t2,
      export_t1: d.export_t1,
      export_t2: d.export_t2,
      gas_m3: d.gas_m3,
      water_m3: d.water_m3,
      cost: costOf(d, settings),
    }
  })
}

// ---------- Historiek per uur / dag / maand ----------

function bucketKeys(period: EnergyResponse['period'], from: number, to: number, tz: string): { key: string; ts: number }[] {
  const keys: { key: string; ts: number }[] = []
  if (period === 'hour') {
    for (let t = from - (from % 3600); t < to && keys.length < 24 * 62; t += 3600) keys.push({ key: String(t), ts: t })
  } else if (period === 'day') {
    let t = startOfLocalDay(from, tz)
    while (t < to && keys.length < 800) {
      keys.push({ key: localDay(t, tz), ts: t })
      const p = localParts(t + 36 * 3600, tz) // volgende dag (robuust bij zomertijd)
      t = zonedToUnix(p.year, p.month, p.day, tz)
    }
  } else {
    let t = startOfLocalMonth(from, tz)
    while (t < to && keys.length < 240) {
      keys.push({ key: localMonth(t, tz), ts: t })
      t = startOfLocalMonth(t, tz, 1)
    }
  }
  return keys
}

export async function energyHistory(
  db: D1Database,
  period: EnergyResponse['period'],
  from: number,
  to: number,
  tz: string,
  settings: Settings,
): Promise<EnergyResponse> {
  type Row = Record<string, number | string | null> & { k: string }
  let rows: Row[]
  if (period === 'hour') {
    const { results } = await db
      .prepare(
        `SELECT CAST(ts AS TEXT) AS k, ts, ${COUNTERS.join(', ')}, power_max, power_avg, avg15m_max AS peak15m_w
         FROM readings_hour WHERE ts >= ? AND ts < ? ORDER BY ts`,
      )
      .bind(from - 6 * 3600, to)
      .all<Row>()
    rows = results
  } else {
    const group = period === 'day' ? 'local_day' : 'local_month'
    const margin = period === 'day' ? 3 * 86400 : 40 * 86400
    const cols = COUNTERS.map((k) => `MAX(${k}) AS ${k}, MIN(${k}) AS ${k}_min`).join(', ')
    const { results } = await db
      .prepare(
        `SELECT ${group} AS k, MIN(ts) AS ts, ${cols}, MAX(power_max) AS power_max,
           SUM(power_avg * n) / SUM(CASE WHEN power_avg IS NOT NULL THEN n END) AS power_avg,
           MAX(avg15m_max) AS peak15m_w
         FROM readings_hour WHERE ts >= ? AND ts < ? GROUP BY ${group} ORDER BY ${group}`,
      )
      .bind(from - margin, to)
      .all<Row>()
    rows = results
  }

  const computed = new Map<string, EnergyBucket>()
  let prev: Row | null = null
  for (const r of rows) {
    const d = {} as CounterValues
    for (const k of COUNTERS) {
      const cur = r[k] as number | null
      const base = prev ? (prev[k] as number | null) : null
      d[k] = base != null ? delta(cur, base) : delta(cur, (r[`${k}_min`] as number | null) ?? null)
    }
    fillTotals(d)
    computed.set(r.k, {
      key: r.k,
      ts: Number(r.ts),
      ...d,
      power_max: (r.power_max as number | null) ?? null,
      power_avg: r.power_avg == null ? null : Math.round(Number(r.power_avg)),
      peak15m_w: (r.peak15m_w as number | null) ?? null,
      cost: costOf(d, settings),
    })
    prev = r
  }

  const buckets: EnergyBucket[] = bucketKeys(period, from, to, tz).map(({ key, ts }) => {
    const b = computed.get(key)
    if (b) return { ...b, key, ts }
    const blank = Object.fromEntries(COUNTERS.map((k) => [k, null])) as CounterValues
    return { key, ts, ...blank, power_max: null, power_avg: null, peak15m_w: null, cost: null }
  })

  const totals = Object.fromEntries(COUNTERS.map((k) => [k, null])) as CounterValues & { cost: number | null }
  for (const b of buckets) {
    for (const k of COUNTERS) if (b[k] != null) totals[k] = round((totals[k] ?? 0) + (b[k] as number))
  }
  totals.cost = costOf(totals, settings)
  return { period, buckets, totals }
}

// ---------- Capaciteitstarief ----------

export async function capacitySummary(
  db: D1Database,
  now: number,
  tz: string,
  settings: Settings,
  live: { monthly_power_peak_w?: number; monthly_power_peak_timestamp?: string; average_power_15m_w?: number } | null,
): Promise<CapacitySummary> {
  const fromMonth = localMonth(startOfLocalMonth(now, tz, -12), tz)
  let { results } = await db
    .prepare('SELECT month, peak_w, peak_ts FROM monthly_peaks WHERE month >= ? ORDER BY month')
    .bind(fromMonth)
    .all<{ month: string; peak_w: number; peak_ts: string | null }>()

  if (results.length === 0) {
    // Meter zonder maandpiek-veld: benadering op basis van de hoogste 15-min-gemiddelden per uur.
    const fb = await db
      .prepare(
        'SELECT local_month AS month, MAX(avg15m_max) AS peak_w, NULL AS peak_ts FROM readings_hour WHERE ts >= ? AND avg15m_max IS NOT NULL GROUP BY local_month ORDER BY local_month',
      )
      .bind(startOfLocalMonth(now, tz, -12))
      .all<{ month: string; peak_w: number; peak_ts: string | null }>()
    results = fb.results
  }

  const months: MonthPeak[] = results.map((r) => ({ month: r.month, peak_w: r.peak_w, peak_ts: r.peak_ts }))
  const currentMonth = localMonth(now, tz)
  if (live?.monthly_power_peak_w != null) {
    const existing = months.find((x) => x.month === currentMonth)
    if (existing) {
      existing.peak_w = live.monthly_power_peak_w
      existing.peak_ts = live.monthly_power_peak_timestamp ?? existing.peak_ts
    } else {
      months.push({ month: currentMonth, peak_w: live.monthly_power_peak_w, peak_ts: live.monthly_power_peak_timestamp ?? null })
    }
  }
  // Laatste 12 maanden (incl. huidige). Elke maandpiek telt minstens 2,5 kW (Belgische regel).
  const last12 = months.slice(-12)
  const rolling = last12.length
    ? last12.reduce((sum, x) => sum + Math.max(2.5, (x.peak_w ?? 0) / 1000), 0) / last12.length
    : null
  const cur = months.find((x) => x.month === currentMonth)
  return {
    currentMonthPeakW: cur?.peak_w ?? null,
    currentMonthPeakTs: cur?.peak_ts ?? null,
    currentAvg15mW: live?.average_power_15m_w ?? null,
    rolling12mAvgKw: rolling == null ? null : round(rolling, 3),
    estimatedYearCost: rolling == null ? null : round(rolling * settings.capacityPricePerKwYear, 2),
    months: months.slice(-13),
  }
}
