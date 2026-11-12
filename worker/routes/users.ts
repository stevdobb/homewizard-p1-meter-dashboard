import { Hono } from 'hono'
import type { UserItem } from '../../shared/types'
import type { AppEnv } from '../env'
import { pbkdf2Iterations, requireAdmin } from '../lib/auth'
import { hashPassword } from '../lib/crypto'
import { nowSec } from '../lib/time'

export const users = new Hono<AppEnv>()

users.use('*', requireAdmin)

users.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, username, role, created_at, last_login_at FROM users ORDER BY username',
  ).all<UserItem>()
  return c.json({ users: results })
})

users.post('/', async (c) => {
  const body = await c.req.json<{ username?: string; password?: string; role?: string }>().catch(() => null)
  const username = String(body?.username ?? '').trim()
  const password = String(body?.password ?? '')
  const role = body?.role === 'viewer' ? 'viewer' : 'admin'
  if (!/^[a-zA-Z0-9._@-]{3,64}$/.test(username)) {
    return c.json({ error: 'Gebruikersnaam: 3–64 tekens (letters, cijfers, . _ @ -).' }, 400)
  }
  if (password.length < 10) return c.json({ error: 'Wachtwoord moet minstens 10 tekens hebben.' }, 400)
  const exists = await c.env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first()
  if (exists) return c.json({ error: 'Deze gebruikersnaam bestaat al.' }, 409)
  const hash = await hashPassword(password, pbkdf2Iterations(c.env))
  await c.env.DB.prepare('INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)')
    .bind(username, hash, role, nowSec())
    .run()
  return c.json({ ok: true }, 201)
})

users.patch('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const body = await c.req.json<{ password?: string; role?: string }>().catch(() => null)
  const me = c.get('user')
  if (body?.role && body.role !== 'admin' && body.role !== 'viewer') return c.json({ error: 'Ongeldige rol.' }, 400)
  if (body?.role && id === me.id && body.role !== 'admin') {
    return c.json({ error: 'Je kan je eigen adminrechten niet afnemen.' }, 400)
  }
  if (body?.password !== undefined) {
    if (String(body.password).length < 10) return c.json({ error: 'Wachtwoord moet minstens 10 tekens hebben.' }, 400)
    const hash = await hashPassword(String(body.password), pbkdf2Iterations(c.env))
    await c.env.DB.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?')
      .bind(hash, id)
      .run()
  }
  if (body?.role) {
    await c.env.DB.prepare('UPDATE users SET role = ?, token_version = token_version + 1 WHERE id = ?').bind(body.role, id).run()
  }
  return c.json({ ok: true })
})

users.delete('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (id === c.get('user').id) return c.json({ error: 'Je kan jezelf niet verwijderen.' }, 400)
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run()
  return c.json({ ok: true })
})
