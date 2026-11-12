import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import type { AppEnv, Env } from './env'
import { requireCsrfHeader, requireUser } from './lib/auth'
import { agentOfflineAfter, getSettings, getState } from './lib/db'
import { nowSec } from './lib/time'
import { agent } from './routes/agent'
import { auth } from './routes/auth'
import { data } from './routes/data'
import { users } from './routes/users'

const app = new Hono<AppEnv>().basePath('/api')

app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-origin' }))

app.get('/health', (c) => c.json({ ok: true, time: nowSec() }))

// Lokale agent (Bearer-token)
app.route('/agent', agent)

// Login/logout
app.route('/auth', auth)

// Alles hieronder vereist een ingelogde gebruiker
app.use('/*', requireUser, requireCsrfHeader)
app.route('/users', users)
app.route('/', data)

app.notFound((c) => c.json({ error: 'not found' }, 404))
app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status)
  console.error(err)
  return c.json({ error: 'Interne fout' }, 500)
})

/** Cron: elke 5 min offline-detectie, dagelijks opruimen. */
async function scheduled(controller: ScheduledController, env: Env) {
  const now = nowSec()
  const db = env.DB

  // 1) Agent offline?
  const live = await getState(db, 'live')
  if (live && now - live.updated_at > agentOfflineAfter(env)) {
    const status = await getState<{ offline?: boolean }>(db, 'agent_status')
    if (!status?.value.offline) {
      await db.batch([
        db.prepare("INSERT INTO state (key, value, updated_at) VALUES ('agent_status', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
          .bind(JSON.stringify({ offline: true, since: live.updated_at }), now),
        db.prepare('INSERT INTO events (ts, type, detail, value) VALUES (?, ?, ?, NULL)')
          .bind(now, 'agent_offline', 'Agent stuurt geen data meer'),
      ])
    }
  }

  // Commando's die al 10 minuten 'sent' zijn zonder antwoord → fout
  await db.prepare("UPDATE commands SET status = 'error', result = ?, updated_at = ? WHERE status IN ('sent','pending') AND created_at < ?")
    .bind(JSON.stringify('Geen antwoord van de agent (timeout)'), now, now - 600)
    .run()

  // 2) Dagelijkse opkuis (cron "17 3 * * *")
  if (controller.cron === '17 3 * * *') {
    const settings = await getSettings(db)
    await db.batch([
      db.prepare('DELETE FROM readings_minute WHERE ts < ?').bind(now - settings.minuteRetentionDays * 86400),
      db.prepare('DELETE FROM login_attempts WHERE ts < ?').bind(now - 86400),
      db.prepare('DELETE FROM commands WHERE created_at < ?').bind(now - 30 * 86400),
      db.prepare('DELETE FROM events WHERE ts < ?').bind(now - 3 * 365 * 86400),
    ])
  }
}

export default {
  fetch: app.fetch,
  scheduled: (controller, env, ctx) => {
    ctx.waitUntil(scheduled(controller, env))
  },
} satisfies ExportedHandler<Env>
