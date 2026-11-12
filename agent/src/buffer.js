import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { log } from './log.js'

const MAX_MINUTES = 60 * 24 * 30 // max. 30 dagen bufferen als het dashboard onbereikbaar is

/** Wachtrij met minuutdata die nog niet bevestigd is door het dashboard. Overleeft een herstart. */
export class MinuteBuffer {
  constructor(file) {
    this.file = file
    this.items = []
    this.dirty = false
    if (file && existsSync(file)) {
      try {
        this.items = JSON.parse(readFileSync(file, 'utf8'))
        if (this.items.length) log.info(`${this.items.length} gebufferde minuten geladen uit ${file}`)
      } catch (e) {
        log.warn('Buffer kon niet gelezen worden, start leeg:', e.message)
      }
    }
  }

  push(m) {
    const last = this.items[this.items.length - 1]
    if (last && last.ts === m.ts) this.items[this.items.length - 1] = m
    else this.items.push(m)
    if (this.items.length > MAX_MINUTES) this.items.splice(0, this.items.length - MAX_MINUTES)
    this.dirty = true
  }

  peek(max) {
    return this.items.slice(0, max)
  }

  /** Verwijdert de bevestigde minuten (op basis van ts). */
  ack(sent) {
    const sentTs = new Set(sent.map((m) => m.ts))
    this.items = this.items.filter((m) => !sentTs.has(m.ts))
    this.dirty = true
  }

  get size() {
    return this.items.length
  }

  persist() {
    if (!this.file || !this.dirty) return
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const tmp = `${this.file}.tmp`
      writeFileSync(tmp, JSON.stringify(this.items))
      renameSync(tmp, this.file)
      this.dirty = false
    } catch (e) {
      log.warn('Buffer opslaan mislukt:', e.message)
    }
  }
}
