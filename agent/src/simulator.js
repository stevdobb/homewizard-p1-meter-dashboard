/**
 * Simulator van een HomeWizard P1-meter (3-fase, zonnepanelen, gas en water).
 * Handig om het dashboard te testen zonder echte meter (`npm run simulate`).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const pad = (n) => String(n).padStart(2, '0')
const localIso = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
const r3 = (v) => Math.round(v * 1000) / 1000

export class Simulator {
  constructor(stateFile) {
    this.stateFile = stateFile
    this.s = {
      lastMs: null,
      import: [10234.512, 8123.204],
      export: [3120.118, 1880.402],
      gas: 4521.302,
      water: 812.411,
      sags: [2, 1, 0],
      swells: [0, 0, 1],
      anyFail: 6,
      longFail: 2,
      quarterStart: 0,
      quarterWh: 0,
      monthKey: null,
      monthPeakW: 0,
      monthPeakTs: null,
      cloud: 0.8,
      kettleUntil: 0,
      ovenUntil: 0,
      washerUntil: 0,
    }
    if (stateFile && existsSync(stateFile)) {
      try {
        Object.assign(this.s, JSON.parse(readFileSync(stateFile, 'utf8')))
      } catch {
        /* start vers */
      }
    }
    this.gasTs = null
    this.system = { wifi_ssid: 'Simulatie-WiFi', wifi_rssi_db: -61, cloud_enabled: true, uptime_s: 0, status_led_brightness_pct: 70, api_v1_enabled: false }
    this.startedAt = Date.now()
  }

  save() {
    if (!this.stateFile) return
    mkdirSync(dirname(this.stateFile), { recursive: true })
    writeFileSync(this.stateFile, JSON.stringify(this.s))
  }

  /** Huishoudelijk verbruik (W) en zonne-opbrengst (W) op tijdstip t. */
  loads(t) {
    const d = new Date(t)
    const h = d.getHours() + d.getMinutes() / 60
    const month = d.getMonth()
    const winter = Math.cos(((month - 0.5) / 12) * 2 * Math.PI) * 0.5 + 0.5 // 1 = januari, 0 = juli
    const s = this.s

    // Wolken: trage random walk
    s.cloud = Math.min(1, Math.max(0.15, s.cloud + (Math.random() - 0.5) * 0.04))
    const dayLen = 8 + (1 - winter) * 8.5
    const sunrise = 13.6 - dayLen / 2
    const sunPos = (h - sunrise) / dayLen
    const pvPeak = 4200 * (0.35 + 0.65 * (1 - winter))
    const pv = sunPos > 0 && sunPos < 1 ? pvPeak * Math.sin(Math.PI * sunPos) ** 1.4 * s.cloud : 0

    let load = 170 + Math.random() * 40
    load += Math.sin(t / 240000) > 0.2 ? 95 : 0 // koelkast
    if (h > 6.5 && h < 8.5) load += 350 + Math.random() * 150
    if (h > 17 && h < 22.5) load += 450 + Math.random() * 250
    if (winter > 0.5) load += (winter - 0.5) * 2 * (h < 7 || h > 16 ? 1300 : 650) // warmtepomp
    if (t > s.kettleUntil && Math.random() < 0.0009) s.kettleUntil = t + 180_000
    if (t < s.kettleUntil) load += 2100
    if (t > s.ovenUntil && h > 17 && h < 19.5 && Math.random() < 0.0015) s.ovenUntil = t + 2_400_000
    if (t < s.ovenUntil) load += 1800 + Math.random() * 300
    if (t > s.washerUntil && h > 9 && h < 15 && Math.random() < 0.0004) s.washerUntil = t + 5_400_000
    if (t < s.washerUntil) load += t - (s.washerUntil - 5_400_000) < 1_200_000 ? 2000 : 250
    return { load, pv, h, winter, d }
  }

  /** Volgende meting; `t` in ms. */
  step(t = Date.now()) {
    const s = this.s
    const dtH = s.lastMs ? Math.min(3600_000, Math.max(0, t - s.lastMs)) / 3600_000 : 0
    s.lastMs = t
    const { load, pv, h, winter, d } = this.loads(t)
    const net = load - pv
    const weekday = d.getDay() > 0 && d.getDay() < 6
    const tariff = weekday && h >= 7 && h < 22 ? 1 : 2

    // Tellers integreren
    if (net > 0) s.import[tariff - 1] += (net / 1000) * dtH
    else s.export[tariff - 1] += (-net / 1000) * dtH
    const heating = winter > 0.4 && (h < 9 || h > 16) ? 0.75 * winter : 0.03
    const shower = (h > 6.8 && h < 7.6) || (h > 21 && h < 21.4) ? 0.4 : 0
    s.gas += (heating + shower) * dtH * (0.7 + Math.random() * 0.6)
    s.water += (shower ? 0.25 : Math.random() < 0.02 ? 0.12 : 0.002) * dtH

    // Kwartiergemiddelde + maandpiek (Belgisch capaciteitstarief)
    const qStart = Math.floor(t / 900_000) * 900_000
    if (s.quarterStart !== qStart) {
      if (s.quarterStart) {
        const avg = s.quarterWh / 0.25
        const monthKey = `${d.getFullYear()}-${d.getMonth()}`
        if (s.monthKey !== monthKey) {
          s.monthKey = monthKey
          s.monthPeakW = 0
          s.monthPeakTs = null
        }
        if (avg > s.monthPeakW) {
          s.monthPeakW = Math.round(avg)
          s.monthPeakTs = localIso(new Date(qStart))
        }
      }
      s.quarterStart = qStart
      s.quarterWh = 0
    }
    if (net > 0) s.quarterWh += net * dtH
    const elapsedH = Math.max(1 / 60, (t - qStart) / 3600_000)
    const avg15m = Math.round(s.quarterWh / elapsedH)

    if (Math.random() < 0.00002) s.sags[Math.floor(Math.random() * 3)]++
    if (Math.random() < 0.00001) s.swells[Math.floor(Math.random() * 3)]++

    // Fasen: omvormer op L1
    const p1 = load * 0.45 - pv
    const p2 = load * 0.3
    const p3 = load * 0.25
    const v1 = 230.5 + (Math.random() - 0.5) * 2 + Math.max(0, -p1) * 0.0016
    const v2 = 229.8 + (Math.random() - 0.5) * 2
    const v3 = 231.1 + (Math.random() - 0.5) * 2
    const minuteOf5 = Math.floor(t / 300_000) * 300_000
    this.gasTs = localIso(new Date(minuteOf5))
    this.system.uptime_s = Math.round((Date.now() - this.startedAt) / 1000) + 86_400 * 3
    this.system.wifi_rssi_db = -58 - Math.round(Math.random() * 8)

    const imp = s.import.map(r3)
    const exp = s.export.map(r3)
    return {
      protocol_version: 50,
      meter_model: 'Fluvius  253770234_A',
      unique_id: '3153414731313030303030303030303030',
      timestamp: localIso(d),
      tariff,
      energy_import_kwh: r3(imp[0] + imp[1]),
      energy_import_t1_kwh: imp[0],
      energy_import_t2_kwh: imp[1],
      energy_export_kwh: r3(exp[0] + exp[1]),
      energy_export_t1_kwh: exp[0],
      energy_export_t2_kwh: exp[1],
      power_w: Math.round(net),
      power_l1_w: Math.round(p1),
      power_l2_w: Math.round(p2),
      power_l3_w: Math.round(p3),
      voltage_l1_v: Math.round(v1 * 10) / 10,
      voltage_l2_v: Math.round(v2 * 10) / 10,
      voltage_l3_v: Math.round(v3 * 10) / 10,
      current_a: r3(Math.abs(p1 / v1) + Math.abs(p2 / v2) + Math.abs(p3 / v3)),
      current_l1_a: r3(p1 / v1),
      current_l2_a: r3(p2 / v2),
      current_l3_a: r3(p3 / v3),
      frequency_hz: Math.round((50 + (Math.random() - 0.5) * 0.06) * 1000) / 1000,
      voltage_sag_l1_count: s.sags[0],
      voltage_sag_l2_count: s.sags[1],
      voltage_sag_l3_count: s.sags[2],
      voltage_swell_l1_count: s.swells[0],
      voltage_swell_l2_count: s.swells[1],
      voltage_swell_l3_count: s.swells[2],
      any_power_fail_count: s.anyFail,
      long_power_fail_count: s.longFail,
      average_power_15m_w: avg15m,
      monthly_power_peak_w: s.monthPeakW || avg15m,
      monthly_power_peak_timestamp: s.monthPeakTs ?? localIso(new Date(qStart)),
      external: [
        { unique_id: '3756123456789012345678', type: 'gas_meter', timestamp: this.gasTs, value: r3(s.gas), unit: 'm3' },
        { unique_id: '3757987654321098765432', type: 'water_meter', timestamp: localIso(d), value: r3(s.water), unit: 'm3' },
      ],
    }
  }

  device() {
    return { product_name: 'P1 Meter', product_type: 'HWE-P1', serial: '5c2fafsim001', firmware_version: '6.06', api_version: '2.2.0' }
  }

  telegram(m) {
    const f = (v, w = 10, d = 3) => v.toFixed(d).padStart(w, '0')
    const ts = (m.timestamp ?? '').replace(/[-T:]/g, '').slice(2) + 'W'
    const lines = [
      '/FLU5\\253770234_A',
      '',
      '0-0:96.1.4(50217)',
      `0-0:96.1.1(${m.unique_id})`,
      `0-0:1.0.0(${ts})`,
      `1-0:1.8.1(${f(m.energy_import_t1_kwh)}*kWh)`,
      `1-0:1.8.2(${f(m.energy_import_t2_kwh)}*kWh)`,
      `1-0:2.8.1(${f(m.energy_export_t1_kwh)}*kWh)`,
      `1-0:2.8.2(${f(m.energy_export_t2_kwh)}*kWh)`,
      `0-0:96.14.0(${String(m.tariff).padStart(4, '0')})`,
      `1-0:1.4.0(${f(m.average_power_15m_w / 1000, 6)}*kW)`,
      `1-0:1.6.0(${ts})(${f(m.monthly_power_peak_w / 1000, 6)}*kW)`,
      `1-0:1.7.0(${f(Math.max(0, m.power_w) / 1000, 6)}*kW)`,
      `1-0:2.7.0(${f(Math.max(0, -m.power_w) / 1000, 6)}*kW)`,
      `1-0:21.7.0(${f(Math.max(0, m.power_l1_w) / 1000, 6)}*kW)`,
      `1-0:41.7.0(${f(Math.max(0, m.power_l2_w) / 1000, 6)}*kW)`,
      `1-0:61.7.0(${f(Math.max(0, m.power_l3_w) / 1000, 6)}*kW)`,
      `1-0:22.7.0(${f(Math.max(0, -m.power_l1_w) / 1000, 6)}*kW)`,
      `1-0:32.7.0(${f(m.voltage_l1_v, 5, 1)}*V)`,
      `1-0:52.7.0(${f(m.voltage_l2_v, 5, 1)}*V)`,
      `1-0:72.7.0(${f(m.voltage_l3_v, 5, 1)}*V)`,
      `1-0:31.7.0(${f(Math.abs(m.current_l1_a), 5, 2)}*A)`,
      `1-0:51.7.0(${f(Math.abs(m.current_l2_a), 5, 2)}*A)`,
      `1-0:71.7.0(${f(Math.abs(m.current_l3_a), 5, 2)}*A)`,
      '0-1:24.1.0(003)',
      `0-1:96.1.1(${m.external[0].unique_id})`,
      `0-1:24.2.3(${m.external[0].timestamp.replace(/[-T:]/g, '').slice(2)}W)(${f(m.external[0].value, 9)}*m3)`,
      '!',
    ]
    return lines.join('\r\n') + 'A1B2\r\n'
  }

  async handleCommand(cmd) {
    switch (cmd.type) {
      case 'system':
        Object.assign(this.system, cmd.payload ?? {})
        return { ...this.system }
      case 'identify':
      case 'reboot':
      case 'refresh':
        return null
      case 'batteries':
        throw new Error('Geen Plug-In Batteries gekoppeld (simulatie)')
      default:
        throw new Error('Onbekend commando')
    }
  }
}
