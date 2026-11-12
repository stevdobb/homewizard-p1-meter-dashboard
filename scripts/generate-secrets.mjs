#!/usr/bin/env node
// Genereert sterke willekeurige waarden voor SESSION_SECRET en AGENT_TOKEN.
//   npm run secrets:generate
import { randomBytes } from 'node:crypto'

const session = randomBytes(32).toString('hex')
const agent = randomBytes(24).toString('hex')

console.log(`
SESSION_SECRET=${session}
AGENT_TOKEN=${agent}

In Cloudflare zetten:
  npx wrangler secret put SESSION_SECRET   (plak de waarde hierboven)
  npx wrangler secret put AGENT_TOKEN      (plak de waarde hierboven, ook in agent/.env)
  npx wrangler secret put ADMIN_USERNAME
  npx wrangler secret put ADMIN_PASSWORD   (min. 10 tekens)

Lokaal ontwikkelen: zet dezelfde regels in .dev.vars (zie .dev.vars.example).
`)
