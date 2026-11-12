/**
 * Bundelt metingen (±1/s) tot één record per minuut.
 * Gemiddelden voor vermogen/spanning/stroom, laatste waarde voor tellerstanden.
 */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const round = (v, d) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d)

function externalValue(m, type) {
  const ext = Array.isArray(m.external) ? m.external.find((e) => e?.type === type && isNum(e.value)) : null
  if (!ext) return null
  // Sommige watermeters rapporteren in liter
  if (type === 'water_meter' && String(ext.unit).toLowerCase() === 'l') return ext.value / 1000
  return ext.value
}

function sumTariffs(m, dir) {
  const parts = [1, 2, 3, 4].map((t) => m[`energy_${dir}_t${t}_kwh`]).filter(isNum)
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null
}

const AVG_FIELDS = {
  power_l1: 'power_l1_w',
  power_l2: 'power_l2_w',
  power_l3: 'power_l3_w',
  voltage_l1: 'voltage_l1_v',
  voltage_l2: 'voltage_l2_v',
  voltage_l3: 'voltage_l3_v',
  current_l1: 'current_l1_a',
  current_l2: 'current_l2_a',
  current_l3: 'current_l3_a',
  frequency: 'frequency_hz',
}

export class MinuteAggregator {
  constructor(onMinute) {
    this.onMinute = onMinute
    this.bucket = null
  }

  /** @param {object} m meting volgens /api/measurement  @param {number} nowMs */
  add(m, nowMs = Date.now()) {
    const ts = Math.floor(nowMs / 60000) * 60
    if (this.bucket && this.bucket.ts !== ts) this.flush()
    if (!this.bucket) this.bucket = this.empty(ts)
    const b = this.bucket
    b.n++
    if (isNum(m.power_w)) {
      b.powerSum += m.power_w
      b.powerN++
      b.power_min = b.power_min == null ? m.power_w : Math.min(b.power_min, m.power_w)
      b.power_max = b.power_max == null ? m.power_w : Math.max(b.power_max, m.power_w)
    }
    for (const [k, src] of Object.entries(AVG_FIELDS)) {
      if (isNum(m[src])) {
        b.sums[k] = (b.sums[k] ?? 0) + m[src]
        b.counts[k] = (b.counts[k] ?? 0) + 1
      }
    }
    // Spanning: min/max over alle fasen (of enkel voltage_v bij 1-fase)
    for (const v of [m.voltage_l1_v, m.voltage_l2_v, m.voltage_l3_v, m.voltage_v]) {
      if (!isNum(v)) continue
      b.voltage_min = b.voltage_min == null ? v : Math.min(b.voltage_min, v)
      b.voltage_max = b.voltage_max == null ? v : Math.max(b.voltage_max, v)
    }
    if (isNum(m.voltage_v) && !isNum(m.voltage_l1_v)) {
      b.sums.voltage_l1 = (b.sums.voltage_l1 ?? 0) + m.voltage_v
      b.counts.voltage_l1 = (b.counts.voltage_l1 ?? 0) + 1
    }
    if (isNum(m.current_a) && !isNum(m.current_l1_a)) {
      b.sums.current_l1 = (b.sums.current_l1 ?? 0) + m.current_a
      b.counts.current_l1 = (b.counts.current_l1 ?? 0) + 1
    }
    // Laatste waarden
    const last = b.last
    const set = (k, v) => {
      if (isNum(v)) last[k] = v
    }
    set('avg15m', m.average_power_15m_w)
    set('monthly_peak_w', m.monthly_power_peak_w)
    if (typeof m.monthly_power_peak_timestamp === 'string') last.monthly_peak_ts = m.monthly_power_peak_timestamp
    set('import_kwh', isNum(m.energy_import_kwh) ? m.energy_import_kwh : sumTariffs(m, 'import'))
    set('export_kwh', isNum(m.energy_export_kwh) ? m.energy_export_kwh : sumTariffs(m, 'export'))
    for (const t of [1, 2, 3, 4]) {
      set(`import_t${t}`, m[`energy_import_t${t}_kwh`])
      set(`export_t${t}`, m[`energy_export_t${t}_kwh`])
    }
    set('gas_m3', externalValue(m, 'gas_meter'))
    set('water_m3', externalValue(m, 'water_meter'))
    set('tariff', m.tariff)
  }

  empty(ts) {
    return { ts, n: 0, powerSum: 0, powerN: 0, power_min: null, power_max: null, voltage_min: null, voltage_max: null, sums: {}, counts: {}, last: {} }
  }

  /** Huidige minuut afsluiten en doorgeven. */
  flush() {
    const b = this.bucket
    this.bucket = null
    if (!b || b.n === 0) return
    const avg = (k, d) => (b.counts[k] ? round(b.sums[k] / b.counts[k], d) : null)
    const l = b.last
    this.onMinute({
      ts: b.ts,
      n: b.n,
      power_avg: b.powerN ? round(b.powerSum / b.powerN, 1) : null,
      power_min: b.power_min,
      power_max: b.power_max,
      power_l1: avg('power_l1', 1),
      power_l2: avg('power_l2', 1),
      power_l3: avg('power_l3', 1),
      voltage_l1: avg('voltage_l1', 2),
      voltage_l2: avg('voltage_l2', 2),
      voltage_l3: avg('voltage_l3', 2),
      voltage_min: b.voltage_min,
      voltage_max: b.voltage_max,
      current_l1: avg('current_l1', 3),
      current_l2: avg('current_l2', 3),
      current_l3: avg('current_l3', 3),
      frequency: avg('frequency', 3),
      avg15m: l.avg15m ?? null,
      monthly_peak_w: l.monthly_peak_w ?? null,
      monthly_peak_ts: l.monthly_peak_ts ?? null,
      import_kwh: l.import_kwh ?? null,
      export_kwh: l.export_kwh ?? null,
      import_t1: l.import_t1 ?? null,
      import_t2: l.import_t2 ?? null,
      import_t3: l.import_t3 ?? null,
      import_t4: l.import_t4 ?? null,
      export_t1: l.export_t1 ?? null,
      export_t2: l.export_t2 ?? null,
      export_t3: l.export_t3 ?? null,
      export_t4: l.export_t4 ?? null,
      gas_m3: l.gas_m3 ?? null,
      water_m3: l.water_m3 ?? null,
      tariff: l.tariff ?? null,
    })
  }
}
