#!/usr/bin/env node
/**
 * P1-agent: draait op je thuisnetwerk (Raspberry Pi, NAS, Docker, ...).
 *  - leest de HomeWizard P1-meter realtime uit (WebSocket, met HTTP-fallback)
 *  - bundelt metingen per minuut en buffert ze lokaal als het internet wegvalt
 *  - stuurt alles naar het Cloudflare-dashboard
 *  - voert acties uit die je in het dashboard start (identify, LED, cloud, reboot, ...)
 */
import { hostname } from 'node:os'
import { dirname, join } from 'node:path'
import { MinuteAggregator } from './aggregator.js'
import { MinuteBuffer } from './buffer.js'
import { loadConfig } from './config.js'
import { DashboardClient } from './dashboard-client.js'
import { log } from './log.js'
import { P1Client } from './p1-client.js'
import { Simulator } from './simulator.js'
import { readTermuxBattery } from './termux-battery.js'

const { cfg, errors } = loadConfig()
if (errors.length) {
  for (const e of errors) log.error(e)
  log.error('Zie agent/.env.example voor alle instellingen.')
  process.exit(1)
}

const dashboard = new DashboardClient(cfg.dashboard)
const buffer = new MinuteBuffer(cfg.bufferFile)
const aggregator = new MinuteAggregator((m) => buffer.push(m))
const sim = cfg.simulate ? new Simulator(join(dirname(cfg.bufferFile), 'sim-state.json')) : null
const p1 = cfg.simulate ? null : new P1Client(cfg.p1)

let latest = null
let latestAt = 0
let wsConnected = false
let lastError = null
let commandResults = []
let lastInfoAt = 0
let lastTelegramAt = 0
let lastAndroidBatteryAt = 0
let androidBattery = null
let forceInfo = true
const startedAt = Math.floor(Date.now() / 1000)

function onMeasurement(m) {
  latest = m
  latestAt = Date.now()
  aggregator.add(m, latestAt)
}

// ---------- Bron: simulator, WebSocket of HTTP-polling ----------

let stopWs = null
if (sim) {
  log.info('Simulatiemodus: er wordt geen echte P1-meter gebruikt.')
  setInterval(() => onMeasurement(sim.step()), cfg.sampleIntervalS * 1000)
} else {
  if (cfg.p1.useWebsocket) {
    stopWs = p1.openWebsocket({
      onMeasurement,
      onState: (s) => {
        wsConnected = s === 'connected'
      },
    })
  }
  // HTTP-polling als WebSocket uit staat of geen data levert
  let polling = false
  setInterval(async () => {
    if (polling) return
    if (wsConnected && Date.now() - latestAt < 5000) return
    polling = true
    try {
      onMeasurement(await p1.measurement())
      lastError = null
    } catch (e) {
      lastError = e.message
      log.warn('Meting ophalen mislukt:', e.message)
    } finally {
      polling = false
    }
  }, cfg.sampleIntervalS * 1000)
}

// ---------- Info (device/system/batteries/users/telegram) ----------

async function safe(fn) {
  try {
    return await fn()
  } catch (e) {
    log.debug('Optionele call mislukt:', e.message)
    return null
  }
}

async function collectInfo(now) {
  const info = {}
  const dueInfo = forceInfo || now - lastInfoAt >= cfg.infoIntervalS * 1000
  const dueTelegram = forceInfo || now - lastTelegramAt >= cfg.telegramIntervalS * 1000
  if (!sim && now - lastAndroidBatteryAt >= cfg.infoIntervalS * 1000) {
    lastAndroidBatteryAt = now
    const battery = await safe(readTermuxBattery)
    androidBattery = battery ? { ...battery, updatedAt: Math.floor(now / 1000) } : null
  }
  if (sim) {
    if (dueInfo) {
      info.device = sim.device()
      info.system = { ...sim.system }
      info.users = [{ name: 'local/p1-dashboard', current: true }, { name: 'cloud/homewizard-app' }]
    }
    if (dueTelegram && latest) info.telegram = sim.telegram(latest)
  } else {
    if (dueInfo) {
      const [device, system, batteries, users] = await Promise.all([
        safe(() => p1.device()),
        safe(() => p1.system()),
        safe(() => p1.batteries()),
        safe(() => p1.users()),
      ])
      if (device) info.device = device
      if (system) info.system = system
      if (batteries) info.batteries = batteries
      if (users) info.users = users
    }
    if (dueTelegram) {
      const telegram = await safe(() => p1.telegram())
      if (telegram) info.telegram = telegram
    }
  }
  // Timers enkel resetten als er effectief iets meegestuurd wordt
  return { info, battery: androidBattery, dueInfo: dueInfo && !!(info.device || info.system), dueTelegram: dueTelegram && !!info.telegram }
}

// ---------- Commando's ----------

async function runCommand(cmd) {
  log.info(`Commando #${cmd.id}: ${cmd.type}`, cmd.payload ?? '')
  try {
    let result
    if (sim) {
      result = await sim.handleCommand(cmd)
    } else {
      switch (cmd.type) {
        case 'identify':
          result = await p1.identify()
          break
        case 'reboot':
          result = await p1.reboot()
          break
        case 'system':
          result = await p1.setSystem(cmd.payload)
          break
        case 'batteries':
          result = await p1.setBatteries(cmd.payload)
          break
        case 'refresh':
          result = null
          break
        default:
          throw new Error(`Onbekend commando: ${cmd.type}`)
      }
    }
    commandResults.push({ id: cmd.id, ok: true, result: result ?? null })
  } catch (e) {
    log.warn(`Commando #${cmd.id} mislukt:`, e.message)
    commandResults.push({ id: cmd.id, ok: false, error: e.message })
  }
  forceInfo = true // nieuwe toestand meteen doorsturen
}

// ---------- Push-lus ----------

let pushing = false
let failures = 0
let nextPushAt = 0

async function pushOnce() {
  if (pushing) return
  pushing = true
  const now = Date.now()
  try {
    const { info, battery, dueInfo, dueTelegram } = await collectInfo(now)
    const minutes = buffer.peek(1000)
    const results = commandResults
    commandResults = []
    const payload = {
      agent: {
        version: cfg.version,
        host: hostname(),
        pushIntervalS: cfg.pushIntervalS,
        sampleIntervalS: cfg.sampleIntervalS,
        source: sim ? 'simulator' : wsConnected ? 'websocket' : 'http',
        startedAt,
        bufferedMinutes: buffer.size,
        lastError,
        battery,
      },
      measurement: latest && now - latestAt < 60_000 ? latest : null,
      ...info,
      minutes,
      commandResults: results,
    }
    let res
    try {
      res = await dashboard.push(payload)
    } catch (e) {
      commandResults = results.concat(commandResults) // opnieuw proberen
      throw e
    }
    buffer.ack(minutes)
    if (dueInfo) lastInfoAt = now
    if (dueTelegram) lastTelegramAt = now
    if (dueInfo || !forceInfo) forceInfo = false
    if (failures > 0) log.info('Verbinding met dashboard hersteld.')
    failures = 0
    if (minutes.length > 1) log.info(`${res.acceptedMinutes}/${minutes.length} minuten verstuurd (buffer: ${buffer.size})`)
    for (const cmd of res.commands ?? []) await runCommand(cmd)
    // Na commando's of als er nog buffer is: snel opnieuw pushen
    nextPushAt = res.commands?.length || buffer.size > 1 ? Date.now() + 1000 : now + cfg.pushIntervalS * 1000
  } catch (e) {
    failures++
    const backoff = Math.min(300, cfg.pushIntervalS * 2 ** Math.min(failures, 5))
    log.warn(`Push mislukt (${failures}x), opnieuw over ${backoff}s:`, e.message)
    nextPushAt = Date.now() + backoff * 1000
  } finally {
    pushing = false
  }
}

setInterval(() => {
  if (Date.now() >= nextPushAt) pushOnce()
}, 500)

// Elke minuut: lopende minuut afsluiten als er geen nieuwe data meer binnenkomt, buffer bewaren
setInterval(() => {
  if (aggregator.bucket && Date.now() - aggregator.bucket.ts * 1000 > 65_000) aggregator.flush()
  buffer.persist()
  sim?.save()
}, 15_000)

log.info(
  `P1-agent v${cfg.version} gestart → ${cfg.dashboard.url} (push elke ${cfg.pushIntervalS}s` +
    (sim ? ', simulatie)' : `, meter ${cfg.p1.host}${cfg.p1.insecure ? ', TLS-validatie UIT' : ''})`),
)

function shutdown() {
  log.info('Afsluiten…')
  stopWs?.()
  aggregator.flush()
  buffer.persist()
  sim?.save()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
