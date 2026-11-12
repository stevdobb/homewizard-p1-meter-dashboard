#!/usr/bin/env node
/**
 * Koppelt de agent aan je P1-meter en maakt een API-token aan.
 *
 *   npm run pair -- --host 192.168.1.50 [--name p1-dashboard] [--insecure]
 *
 * Druk op de knop van de P1-meter zodra daarom gevraagd wordt.
 */
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { P1Client } from './p1-client.js'

const args = process.argv.slice(2)
const arg = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def
}
const host = arg('host', process.env.P1_HOST)
const name = `local/${arg('name', 'p1-dashboard')}`
const insecure = args.includes('--insecure') || process.env.P1_TLS_INSECURE === 'true'

if (!host) {
  console.error('Gebruik: npm run pair -- --host <ip-adres-van-de-p1-meter>')
  process.exit(1)
}
if (!/^local\/[a-zA-Z0-9\-_/\\# ]{1,40}$/.test(name)) {
  console.error('Ongeldige naam (max. 40 tekens: letters, cijfers, - _ / \\ # spatie).')
  process.exit(1)
}

const here = dirname(fileURLToPath(import.meta.url))
const client = new P1Client({ host, token: '', serial: '', insecure, caFile: join(here, '..', 'certs', 'homewizard-ca.pem') })

console.log(`\nVerbinden met P1-meter op ${host}…`)
console.log('👉 Druk nu kort op de knop van je P1-meter (je hebt 30 seconden na het drukken).\n')

const deadline = Date.now() + 3 * 60_000
let shown = false
while (Date.now() < deadline) {
  try {
    const res = await client.createUser(name)
    console.log('\n✅ Gekoppeld!\n')
    console.log(`   P1_HOST=${host}`)
    console.log(`   P1_TOKEN=${res.token}\n`)
    try {
      const authed = new P1Client({ host, token: res.token, serial: '', insecure, caFile: join(here, '..', 'certs', 'homewizard-ca.pem') })
      const dev = await authed.device()
      console.log(`   Toestel: ${dev.product_name} (${dev.product_type}), firmware ${dev.firmware_version}, API ${dev.api_version}`)
      console.log(`   P1_SERIAL=${dev.serial}   ← optioneel, voor strikte certificaatcontrole\n`)
    } catch {
      /* niet kritisch */
    }
    console.log('Zet deze waarden in agent/.env en start de agent met `npm start`.')
    process.exit(0)
  } catch (e) {
    if (e.code === 'user:creation-not-enabled') {
      if (!shown) {
        process.stdout.write('Wachten op knopdruk')
        shown = true
      } else process.stdout.write('.')
    } else {
      console.error(`\nFout: ${e.message}`)
      if (/certificate|self.signed|CERT/i.test(e.message)) {
        console.error('Certificaatprobleem. Probeer eventueel met --insecure (enkel op je eigen netwerk).')
      }
      process.exit(1)
    }
  }
  await new Promise((r) => setTimeout(r, 2000))
}
console.error('\nTime-out: geen knopdruk gedetecteerd binnen 3 minuten.')
process.exit(1)
