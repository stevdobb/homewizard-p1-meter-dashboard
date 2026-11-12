import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import { sign, verify } from 'hono/jwt'
import type { AppEnv, Env, SessionUser } from '../env'
import { hashPassword, safeStringEqual } from './crypto'
import { nowSec } from './time'

export const SESSION_COOKIE = 'p1_session'
const SHORT_SESSION_S = 60 * 60 * 12 // 12 uur
const LONG_SESSION_S = 60 * 60 * 24 * 30 // 30 dagen ("onthoud mij")

interface SessionPayload {
  sub: number
  usr: string
  tv: number
  exp: number
  iat: number
  [key: string]: unknown
}

function requireSecret(env: Env): string {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new HTTPException(500, { message: 'SESSION_SECRET ontbreekt of is te kort (min. 32 tekens).' })
  }
  return env.SESSION_SECRET
}

export function pbkdf2Iterations(env: Env): number {
  const n = Number(env.PBKDF2_ITERATIONS)
  return Number.isFinite(n) && n >= 1000 ? n : 10_000
}

export async function createSession(
  c: Context<AppEnv>,
  user: { id: number; username: string; token_version: number },
  remember: boolean,
) {
  const ttl = remember ? LONG_SESSION_S : SHORT_SESSION_S
  const now = nowSec()
  const payload: SessionPayload = { sub: user.id, usr: user.username, tv: user.token_version, iat: now, exp: now + ttl }
  const token = await sign(payload, requireSecret(c.env), 'HS256')
  const secure = new URL(c.req.url).protocol === 'https:'
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: 'Lax',
    path: '/',
    // Zonder "onthoud mij" een sessiecookie (verdwijnt bij sluiten browser).
    ...(remember ? { maxAge: ttl } : {}),
  })
}

export function clearSession(c: Context<AppEnv>) {
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
}

/** Vereist een geldige sessie. Controleert ook of de gebruiker nog bestaat en de token-versie klopt. */
export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) return c.json({ error: 'unauthorized' }, 401)
  let payload: SessionPayload
  try {
    payload = (await verify(token, requireSecret(c.env), 'HS256')) as unknown as SessionPayload
  } catch {
    clearSession(c)
    return c.json({ error: 'unauthorized' }, 401)
  }
  const row = await c.env.DB.prepare('SELECT id, username, role, token_version FROM users WHERE id = ?')
    .bind(payload.sub)
    .first<{ id: number; username: string; role: SessionUser['role']; token_version: number }>()
  if (!row || row.token_version !== payload.tv) {
    clearSession(c)
    return c.json({ error: 'unauthorized' }, 401)
  }
  c.set('user', { id: row.id, username: row.username, role: row.role })
  await next()
}

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get('user')?.role !== 'admin') return c.json({ error: 'forbidden' }, 403)
  await next()
}

/**
 * CSRF-bescherming: muterende requests moeten een eigen header meesturen.
 * Een cross-site formulier kan geen custom headers zetten.
 */
export const requireCsrfHeader: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.req.header('x-requested-with') !== 'p1-dashboard') {
    return c.json({ error: 'csrf' }, 403)
  }
  await next()
}

/** Authenticatie van de lokale agent met een Bearer-token. */
export const requireAgent: MiddlewareHandler<AppEnv> = async (c, next) => {
  const expected = c.env.AGENT_TOKEN
  if (!expected || expected.length < 24) return c.json({ error: 'AGENT_TOKEN is niet (goed) ingesteld' }, 500)
  const header = c.req.header('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token || !(await safeStringEqual(token, expected))) return c.json({ error: 'unauthorized' }, 401)
  await next()
}

/**
 * Eerste gebruiker: als de users-tabel leeg is en ADMIN_USERNAME/ADMIN_PASSWORD als secret
 * zijn ingesteld, wordt bij de eerste login met die gegevens een admin aangemaakt.
 */
export async function bootstrapAdminIfNeeded(env: Env, username: string, password: string): Promise<boolean> {
  if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD) return false
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>()
  if ((count?.n ?? 0) > 0) return false
  const okUser = await safeStringEqual(username.toLowerCase(), env.ADMIN_USERNAME.toLowerCase())
  const okPass = await safeStringEqual(password, env.ADMIN_PASSWORD)
  if (!okUser || !okPass) return false
  const hash = await hashPassword(password, pbkdf2Iterations(env))
  await env.DB.prepare("INSERT INTO users (username, password_hash, role, created_at) VALUES (?, ?, 'admin', ?)")
    .bind(env.ADMIN_USERNAME, hash, nowSec())
    .run()
  return true
}
