import { format, formatDistanceToNowStrict } from 'date-fns'
import { nlBE } from 'date-fns/locale'

const LOCALE = 'nl-BE'
const nf = new Map<string, Intl.NumberFormat>()
function numberFormat(min: number, max: number): Intl.NumberFormat {
  const key = `${min}-${max}`
  let f = nf.get(key)
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: min, maximumFractionDigits: max })
    nf.set(key, f)
  }
  return f
}

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const BATTERY_STATUS_LABELS: Record<string, string> = {
  CHARGING: 'Aan het laden',
  DISCHARGING: 'Ontladen',
  FULL: 'Vol',
  NOT_CHARGING: 'Niet aan het laden',
  UNKNOWN: 'Onbekend',
}

export const batteryStatusLabel = (status: string | null | undefined) =>
  status ? (BATTERY_STATUS_LABELS[status.toUpperCase()] ?? status) : 'Status onbekend'

export function num(v: number | null | undefined, decimals = 0, minDecimals = decimals): string {
  return isNum(v) ? numberFormat(minDecimals, decimals).format(v) : '–'
}

/** Vermogen: < 1000 W in W, anders in kW */
export function power(w: number | null | undefined, signed = false): string {
  if (!isNum(w)) return '–'
  const abs = signed ? w : Math.abs(w)
  return Math.abs(abs) >= 1000 ? `${num(abs / 1000, 2, 2)} kW` : `${num(abs, 0)} W`
}

export function powerParts(w: number | null | undefined): { value: string; unit: string } {
  if (!isNum(w)) return { value: '–', unit: 'W' }
  const a = Math.abs(w)
  return a >= 1000 ? { value: num(a / 1000, 2, 2), unit: 'kW' } : { value: num(a, 0), unit: 'W' }
}

export const kwh = (v: number | null | undefined, d = 2) => (isNum(v) ? `${num(v, d, d)} kWh` : '–')
export const m3 = (v: number | null | undefined, d = 3) => (isNum(v) ? `${num(v, d, d)} m³` : '–')
export const volt = (v: number | null | undefined) => (isNum(v) ? `${num(v, 1, 1)} V` : '–')
export const amp = (v: number | null | undefined) => (isNum(v) ? `${num(v, 2, 2)} A` : '–')
export const hz = (v: number | null | undefined) => (isNum(v) ? `${num(v, 3, 2)} Hz` : '–')

export function money(v: number | null | undefined, currency = 'EUR'): string {
  if (!isNum(v)) return '–'
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).format(v)
}

export function pctChange(cur: number | null | undefined, prev: number | null | undefined): number | null {
  if (!isNum(cur) || !isNum(prev) || prev === 0) return null
  return ((cur - prev) / Math.abs(prev)) * 100
}

export function dateTime(tsSec: number | null | undefined, pattern = 'd MMM yyyy HH:mm'): string {
  if (!isNum(tsSec)) return '–'
  return format(new Date(tsSec * 1000), pattern, { locale: nlBE })
}

/** Lokale meter-tijdstring "YYYY-MM-DDTHH:mm:ss" (zonder tijdzone) */
export function meterTime(ts: string | null | undefined, pattern = 'd MMM yyyy HH:mm'): string {
  if (!ts) return '–'
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? ts : format(d, pattern, { locale: nlBE })
}

export function ago(tsSec: number | null | undefined): string {
  if (!isNum(tsSec)) return 'nooit'
  const diff = Date.now() / 1000 - tsSec
  if (diff < 10) return 'zonet'
  return `${formatDistanceToNowStrict(new Date(tsSec * 1000), { locale: nlBE })} geleden`
}

export function duration(seconds: number | null | undefined): string {
  if (!isNum(seconds)) return '–'
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d} d ${h} u`
  if (h > 0) return `${h} u ${m} min`
  return `${m} min`
}

export function monthLabel(key: string, pattern = 'MMM yyyy'): string {
  const [y, m] = key.split('-').map(Number)
  return format(new Date(y, m - 1, 1), pattern, { locale: nlBE })
}

export function dayLabel(key: string, pattern = 'EEE d MMM'): string {
  const [y, m, d] = key.split('-').map(Number)
  return format(new Date(y, m - 1, d), pattern, { locale: nlBE })
}

export { nlBE }
