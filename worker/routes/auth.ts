import { Hono } from 'hono'
import type { AppEnv } from '../env'
import {
  bootstrapAdminIfNeeded,
  clearSession,
  createSession,
  pbkdf2Iterations,
  requireCsrfHeader,
  requireUser,
} from '../lib/auth'
import { hashPassword, verifyPassword } from '../lib/crypto'
import { nowSec } from '../lib/time'

const MAX_ATTEMPTS = 8
const WINDOW_S = 15 * 60

// Dummy-hash zodat een onbekende gebruiker even lang duurt als een fout wachtwoord.
const DUMMY_HASH = 'pbkdf2$sha256$10000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='

export const auth = new Hono<AppEnv>()

auth.use('*', requireCsrfHeader)

auth.post('/login', async (c) => {
  const body = await c.req.json<{ username?: string; password?: string; remember?: boolean }>().catch(() => null)
  const username = String(body?.username ?? '').trim()
  const password = String(body?.password ?? '')
  if (!username || !password || username.length > 64 || password.length > 256) {
    return c.json({ error: 'Gebruikersnaam en wachtwoord zijn verplicht.' }, 400)
  }

  const ip = c.req.header('cf-connecting-ip') ?? 'local'
  const now = nowSec()
  const attempts = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND ts > ?')
    .bind(ip, now - WINDOW_S)
    .first<{ n: number }>()
  if ((attempts?.n ?? 0) >= MAX_ATTEMPTS) {
    return c.json({ error: 'Te veel mislukte pogingen. Probeer het over 15 minuten opnieuw.' }, 429)
  }

  await bootstrapAdminIfNeeded(c.env, username, password)

  const user = await c.env.DB.prepare('SELECT id, username, password_hash, role, token_version FROM users WHERE username = ?')
    .bind(username)
    .first<{ id: number; username: string; password_hash: string; role: string; token_version: number }>()

  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH)
  if (!user || !ok) {
    await c.env.DB.prepare('INSERT INTO login_attempts (ip, ts) VALUES (?, ?)').bind(ip, now).run()
    return c.json({ error: 'Ongeldige gebruikersnaam of wachtwoord.' }, 401)
  }

  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now, user.id),
    c.env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip),
  ])
  await createSession(c, user, Boolean(body?.remember))
  return c.json({ user: { id: user.id, username: user.username, role: user.role } })
})

auth.post('/logout', (c) => {
  clearSession(c)
  return c.json({ ok: true })
})

auth.get('/me', requireUser, (c) => c.json({ user: c.get('user') }))

auth.post('/password', requireUser, async (c) => {
  const body = await c.req.json<{ current?: string; next?: string }>().catch(() => null)
  const current = String(body?.current ?? '')
  const next = String(body?.next ?? '')
  if (next.length < 10) return c.json({ error: 'Het nieuwe wachtwoord moet minstens 10 tekens hebben.' }, 400)
  const me = c.get('user')
  const row = await c.env.DB.prepare('SELECT password_hash, token_version FROM users WHERE id = ?')
    .bind(me.id)
    .first<{ password_hash: string; token_version: number }>()
  if (!row || !(await verifyPassword(current, row.password_hash))) {
    return c.json({ error: 'Huidig wachtwoord is onjuist.' }, 400)
  }
  const hash = await hashPassword(next, pbkdf2Iterations(c.env))
  const tv = row.token_version + 1
  await c.env.DB.prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?').bind(hash, tv, me.id).run()
  // Andere sessies worden ongeldig; de huidige krijgt een nieuwe cookie.
  await createSession(c, { id: me.id, username: me.username, token_version: tv }, true)
  return c.json({ ok: true })
})
