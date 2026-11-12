import { readFileSync } from 'node:fs'
import { Agent, WebSocket, request } from 'undici'
import { log } from './log.js'

/**
 * Client voor de lokale HomeWizard API v2 (HTTPS op poort 443).
 *
 * TLS: het certificaat van de meter is ondertekend door de "HomeWizard Appliance Access CA".
 * We valideren tegen die CA. Als P1_SERIAL is ingesteld, controleren we ook de CN
 * (`appliance/p1dongle/<serial>`), zoals de documentatie aanbeveelt.
 */
export class P1Client {
  constructor({ host, token, serial, insecure, caFile }) {
    this.base = `https://${host}`
    this.host = host
    this.token = token
    const connect = { rejectUnauthorized: !insecure }
    if (!insecure) {
      connect.ca = readFileSync(caFile, 'utf8')
      const expected = serial ? `appliance/p1dongle/${serial}` : null
      connect.checkServerIdentity = (_hostname, cert) => {
        if (!expected) return undefined
        const cn = cert?.subject?.CN
        if (cn !== expected) return new Error(`Onverwacht certificaat: CN=${cn}, verwacht ${expected}`)
        return undefined
      }
    }
    this.dispatcher = new Agent({ connect, keepAliveTimeout: 30_000, connections: 2 })
  }

  headers(extra = {}) {
    const h = { 'X-Api-Version': '2', ...extra }
    if (this.token) h.Authorization = `Bearer ${this.token}`
    return h
  }

  async call(method, path, { body, accept = 'application/json', timeoutMs = 5000 } = {}) {
    const res = await request(`${this.base}${path}`, {
      method,
      dispatcher: this.dispatcher,
      headers: this.headers({
        Accept: accept,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      }),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      headersTimeout: timeoutMs,
      bodyTimeout: timeoutMs,
    })
    const text = await res.body.text()
    if (res.statusCode >= 400) {
      let code = text
      try {
        code = JSON.parse(text).error ?? text
      } catch {
        /* text/plain fout, bv. telegram:no-telegram-received */
      }
      const err = new Error(`${method} ${path} → ${res.statusCode} ${code}`)
      err.status = res.statusCode
      err.code = code
      throw err
    }
    if (res.statusCode === 204 || !text) return null
    return accept === 'application/json' ? JSON.parse(text) : text
  }

  device() { return this.call('GET', '/api') }
  measurement() { return this.call('GET', '/api/measurement') }
  system() { return this.call('GET', '/api/system') }
  setSystem(payload) { return this.call('PUT', '/api/system', { body: payload }) }
  batteries() { return this.call('GET', '/api/batteries') }
  setBatteries(payload) { return this.call('PUT', '/api/batteries', { body: payload }) }
  users() { return this.call('GET', '/api/user') }
  telegram() { return this.call('GET', '/api/telegram', { accept: 'text/plain' }) }
  identify() { return this.call('PUT', '/api/system/identify') }
  reboot() { return this.call('PUT', '/api/system/reboot') }

  /** Token aanvragen (vereist een druk op de knop van de P1-meter). */
  createUser(name) { return this.call('POST', '/api/user', { body: { name } }) }

  /**
   * WebSocket: realtime metingen. `onMeasurement` wordt bij elke update aangeroepen.
   * Geeft een functie terug om de verbinding te sluiten.
   */
  openWebsocket({ onMeasurement, onState }) {
    let ws
    let closed = false
    let retry = 0
    let timer

    const connect = () => {
      if (closed) return
      ws = new WebSocket(`wss://${this.host}/api/ws`, { dispatcher: this.dispatcher })
      ws.addEventListener('open', () => log.debug('WebSocket open'))
      ws.addEventListener('message', (ev) => {
        let msg
        try {
          msg = JSON.parse(String(ev.data))
        } catch {
          return
        }
        switch (msg.type) {
          case 'authorization_requested':
            ws.send(JSON.stringify({ type: 'authorization', data: this.token }))
            break
          case 'authorized':
            retry = 0
            onState?.('connected')
            ws.send(JSON.stringify({ type: 'subscribe', data: 'measurement' }))
            log.info('WebSocket verbonden met P1-meter (realtime metingen)')
            break
          case 'measurement':
            onMeasurement(msg.data)
            break
          case 'error':
            log.warn('WebSocket fout van P1-meter:', msg.data?.message)
            break
          default:
            break
        }
      })
      ws.addEventListener('close', () => {
        onState?.('disconnected')
        if (closed) return
        retry = Math.min(retry + 1, 6)
        const delay = 1000 * 2 ** retry
        log.warn(`WebSocket gesloten, opnieuw verbinden over ${delay / 1000}s`)
        timer = setTimeout(connect, delay)
      })
      ws.addEventListener('error', (e) => log.debug('WebSocket error', e?.message ?? e))
    }
    connect()
    return () => {
      closed = true
      clearTimeout(timer)
      try {
        ws?.close()
      } catch {
        /* negeren */
      }
    }
  }
}
