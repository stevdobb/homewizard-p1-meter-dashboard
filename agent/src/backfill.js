#!/usr/bin/env node
/**
 * Vult het dashboard met gesimuleerde historiek (demo/test).
 *   npm run backfill -- --days 30
 * Daarna `npm run simulate` om live verder te gaan vanaf dezelfde tellerstanden.
 */
import { dirname, join } from 'node:path'
import { MinuteAggregator } from './aggregator.js'
import { loadConfig } from './config.js'
import { DashboardClient } from './dashboard-client.js'
import { Simulator } from './simulator.js'

const { cfg, errors } = loadConfig(['--simulate'])
if (errors.length) {
  errors.forEach((e) => console.error(e))
  process.exit(1)
}
const args = process.argv.slice(2)
const i = args.indexOf('--days')
const days = Math.min(33, Math.max(1, Number(i >= 0 ? args[i + 1] : 30) || 30))

const sim = new Simulator(join(dirname(cfg.bufferFile), 'sim-state.json'))
sim.s.lastMs = null
const dashboard = new DashboardClient(cfg.dashboard)
const minutes = []
const agg = new MinuteAggregator((m) => minutes.push(m))

const end = Math.floor(Date.now() / 60000) * 60000
const start = end - days * 86400_000
let last = null
for (let t = start; t < end; t += 15_000) {
  last = sim.step(t)
  agg.add(last, t)
}
agg.flush()
sim.save()
console.log(`${minutes.length} minuten gegenereerd (${days} dagen). Versturen…`)

const agent = { version: cfg.version, host: 'backfill', pushIntervalS: 10, sampleIntervalS: 1, source: 'simulator', startedAt: Math.floor(Date.now() / 1000), bufferedMinutes: 0 }
for (let k = 0; k < minutes.length; k += 720) {
  const chunk = minutes.slice(k, k + 720)
  const isLast = k + 720 >= minutes.length
  const res = await dashboard.push({ agent, minutes: chunk, measurement: isLast ? last : null })
  process.stdout.write(`\r${Math.min(k + 720, minutes.length)}/${minutes.length} (${res.acceptedMinutes} aanvaard)`)
}
console.log('\nKlaar.')
