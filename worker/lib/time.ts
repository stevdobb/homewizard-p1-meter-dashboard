const cache = new Map<string, Intl.DateTimeFormat>()

function fmt(tz: string): Intl.DateTimeFormat {
  let f = cache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    cache.set(tz, f)
  }
  return f
}

interface LocalParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

export function localParts(tsSec: number, tz: string): LocalParts {
  const p: Record<string, string> = {}
  for (const part of fmt(tz).formatToParts(new Date(tsSec * 1000))) p[part.type] = part.value
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

export function localDay(tsSec: number, tz: string): string {
  const p = localParts(tsSec, tz)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

export function localMonth(tsSec: number, tz: string): string {
  const p = localParts(tsSec, tz)
  return `${p.year}-${pad(p.month)}`
}

/** Offset (seconden) van tz t.o.v. UTC op tijdstip ts. */
function offsetAt(tsSec: number, tz: string): number {
  const p = localParts(tsSec, tz)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000
  return asUtc - tsSec
}

/** Unix-tijd (s) van een lokale kalendertijd in tz. */
export function zonedToUnix(year: number, month: number, day: number, tz: string, hour = 0): number {
  const guess = Date.UTC(year, month - 1, day, hour) / 1000
  const first = guess - offsetAt(guess, tz)
  return guess - offsetAt(first, tz)
}

export function startOfLocalDay(tsSec: number, tz: string): number {
  const p = localParts(tsSec, tz)
  return zonedToUnix(p.year, p.month, p.day, tz)
}

export function startOfLocalMonth(tsSec: number, tz: string, monthOffset = 0): number {
  const p = localParts(tsSec, tz)
  const d = new Date(Date.UTC(p.year, p.month - 1 + monthOffset, 1))
  return zonedToUnix(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, tz)
}

export function startOfLocalYear(tsSec: number, tz: string): number {
  return zonedToUnix(localParts(tsSec, tz).year, 1, 1, tz)
}

/** Lokale tijdstring zonder tijdzone (zoals de meter die stuurt) → maand 'YYYY-MM'. */
export function monthOfMeterTimestamp(ts: string | undefined | null): string | null {
  if (!ts || !/^\d{4}-\d{2}/.test(ts)) return null
  return ts.slice(0, 7)
}

export const nowSec = () => Math.floor(Date.now() / 1000)
