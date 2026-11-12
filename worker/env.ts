export interface Env {
  DB: D1Database
  ASSETS: Fetcher
  /** IANA-tijdzone voor dag/maand-indeling, bv. Europe/Brussels */
  TIMEZONE: string
  /** Na hoeveel seconden zonder push de agent als offline geldt */
  AGENT_OFFLINE_AFTER_S?: string
  /** PBKDF2-iteraties voor nieuwe wachtwoord-hashes (Workers Free: houd dit laag i.v.m. de CPU-limiet) */
  PBKDF2_ITERATIONS?: string
  // ---- secrets (wrangler secret put ...) ----
  SESSION_SECRET: string
  AGENT_TOKEN: string
  ADMIN_USERNAME?: string
  ADMIN_PASSWORD?: string
}

export interface SessionUser {
  id: number
  username: string
  role: 'admin' | 'viewer'
}

export type AppEnv = {
  Bindings: Env
  Variables: { user: SessionUser }
}
