import { request } from 'undici'

/** Stuurt data naar de Cloudflare Worker (`POST /api/agent/push`). */
export class DashboardClient {
  constructor({ url, token }) {
    this.url = `${url}/api/agent/push`
    this.token = token
  }

  async push(payload, timeoutMs = 20_000) {
    const res = await request(this.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
        'User-Agent': 'p1-agent',
      },
      body: JSON.stringify(payload),
      headersTimeout: timeoutMs,
      bodyTimeout: timeoutMs,
    })
    const text = await res.body.text()
    if (res.statusCode >= 400) {
      throw new Error(`Dashboard antwoordde ${res.statusCode}: ${text.slice(0, 200)}`)
    }
    return JSON.parse(text)
  }
}
