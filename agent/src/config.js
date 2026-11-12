import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'))

const bool = (v, d = false) => (v == null || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()))
const int = (v, d) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : d
}

export function loadConfig(argv = process.argv.slice(2)) {
  const env = process.env
  const simulate = argv.includes('--simulate') || bool(env.SIMULATE)
  const cfg = {
    version: pkg.version,
    simulate,
    p1: {
      host: env.P1_HOST ?? '',
      token: env.P1_TOKEN ?? '',
      /** Serienummer (12 hex) → hostname-validatie "appliance/p1dongle/<serial>" */
      serial: (env.P1_SERIAL ?? '').toLowerCase(),
      insecure: bool(env.P1_TLS_INSECURE),
      caFile: env.P1_CA_FILE || join(here, '..', 'certs', 'homewizard-ca.pem'),
      useWebsocket: bool(env.USE_WEBSOCKET, true),
    },
    dashboard: {
      url: (env.DASHBOARD_URL ?? '').replace(/\/+$/, ''),
      token: env.AGENT_TOKEN ?? '',
    },
    pushIntervalS: Math.max(5, int(env.PUSH_INTERVAL_S, 10)),
    sampleIntervalS: Math.max(1, int(env.SAMPLE_INTERVAL_S, 1)),
    infoIntervalS: Math.max(60, int(env.INFO_INTERVAL_S, 300)),
    telegramIntervalS: Math.max(10, int(env.TELEGRAM_INTERVAL_S, 60)),
    bufferFile: env.BUFFER_FILE || join(here, '..', 'data', 'buffer.json'),
    logLevel: env.LOG_LEVEL || 'info',
  }

  const errors = []
  if (!cfg.dashboard.url) errors.push('DASHBOARD_URL ontbreekt (bv. https://p1-dashboard.<jouw-subdomein>.workers.dev)')
  if (!cfg.dashboard.token) errors.push('AGENT_TOKEN ontbreekt (zelfde waarde als het Cloudflare-secret)')
  if (!simulate) {
    if (!cfg.p1.host) errors.push('P1_HOST ontbreekt (IP-adres van de P1-meter)')
    if (!cfg.p1.token) errors.push('P1_TOKEN ontbreekt (maak er een aan met `npm run pair`)')
  }
  return { cfg, errors }
}
