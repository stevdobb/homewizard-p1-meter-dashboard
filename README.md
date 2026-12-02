# P1 Energie – HomeWizard P1 dashboard

Een volledig dashboard voor de **HomeWizard P1-meter** (lokale API v2), gebouwd met **Vue 3 + Vite + shadcn-vue** in de stijl van het [AdminCN-template](https://github.com/shadcnstudio/shadcn-nextjs-admincn-admin-template-free). Het draait gratis op **Cloudflare Workers + D1**, heeft een login en is als **PWA** te installeren op Android.

| | |
|---|---|
| **Overzicht** | live vermogen, afname/injectie/gas/kosten vandaag, vermogen vandaag, capaciteitstarief, laatste 7 dagen, maandtotalen, fasen, gebeurtenissen |
| **Live** | realtime netto vermogen en per fase, spanning/stroom/frequentie, alle meterstanden (T1–T4), gekoppelde gas-/water-/warmtemeters |
| **Elektriciteit** | per uur / dag / maand, afname per tarief en injectie, kosten, piekvermogen, tabelweergave, CSV-export |
| **Gas & water** | verbruik per periode en actuele meterstanden |
| **Capaciteitstarief** | huidig kwartiergemiddelde, maandpiek, 12-maandengemiddelde (min. 2,5 kW), geschatte jaarkost |
| **Netkwaliteit** | spanning per fase (EN 50160-grenzen), stroom, frequentie, spanningsdips/-pieken, stroomonderbrekingen, logboek |
| **P1-telegram** | ruw DSMR-telegram en een ontlede tabel met OBIS-codes |
| **Apparaat** | firmware, wifi, uptime, agent-status, gebruikers op de meter; **bediening**: LED laten knipperen, herstarten, LED-helderheid, cloud aan/uit, API v1 aan/uit, Plug-In Batteries |
| **Instellingen** | energieprijzen, wachtwoord, gebruikersbeheer (beheerder/lezer), thema, app installeren, exports |

## Architectuur

De HomeWizard-API is **enkel bereikbaar op je thuisnetwerk**. Cloudflare kan je meter dus niet rechtstreeks aanspreken. Daarom draait er thuis een kleine **agent** (Node.js) die de meter uitleest en de data naar Cloudflare stuurt:

```
 Thuisnetwerk                                   Cloudflare (gratis)
┌──────────────────┐   HTTPS/WSS   ┌─────────┐   HTTPS push   ┌──────────────────────────┐
│ HomeWizard P1    │ ◀──────────── │  agent  │ ─────────────▶ │ Worker (Hono API)         │
│ (API v2, :443)   │  token + CA   │ (Node)  │ ◀───────────── │  ├─ D1-database (SQLite)  │
└──────────────────┘               └─────────┘  commando's    │  └─ Vue-app (static)      │
                                   Pi / NAS / Docker          └────────────┬─────────────┘
                                                                           │ login (cookie)
                                                                 browser / Android-PWA
```

- **Agent** (`agent/`): realtime via WebSocket (met HTTP-fallback), valideert TLS tegen de HomeWizard-CA, bundelt metingen per minuut, **buffert lokaal** als het internet wegvalt (tot 30 dagen) en voert acties uit die je in het dashboard start.
- **Worker** (`worker/`): Hono-API met login (PBKDF2-wachtwoorden, ondertekende sessiecookie), ingest, historiek-berekeningen en cron-jobs (offline-detectie, opruimen).
- **Database**: je hebt geen aparte database nodig. **Cloudflare D1** zit in het gratis plan (5 GB). Minuutdata wordt standaard 35 dagen bewaard, uurdata blijvend.
- **Frontend** (`src/`): Vue 3, shadcn-vue (reka-ui), Tailwind 4, **Apache ECharts** voor de grafieken, vite-plugin-pwa.

### Past dit in het gratis Cloudflare-plan?

| Limiet (Free) | Verbruik bij push elke 10 s |
|---|---|
| Workers: 100.000 requests/dag | ± 8.700 agent-pushes + je eigen bezoeken |
| D1: 100.000 rijen schrijven/dag | ± 15.000 |
| D1: 5 miljoen rijen lezen/dag | ruim voldoende (het overzicht gebruikt enkel 1-rij-lookups) |
| D1: 5 GB opslag | enkele MB per jaar |

## Installatie

### 1. Repository en Cloudflare

```bash
git clone https://github.com/stevdobb/homewizard-p1-meter-dashboard.git
cd homewizard-p1-meter-dashboard
npm install
npx wrangler login

# D1-database aanmaken en de getoonde database_id in wrangler.jsonc zetten
npx wrangler d1 create p1-dashboard
```

Zet in `wrangler.jsonc` de juiste `database_id`. Pas eventueel `TIMEZONE` aan (standaard `Europe/Brussels`).

### 2. Secrets

```bash
npm run secrets:generate          # toont een SESSION_SECRET en AGENT_TOKEN
npx wrangler secret put SESSION_SECRET
npx wrangler secret put AGENT_TOKEN
npx wrangler secret put ADMIN_USERNAME
npx wrangler secret put ADMIN_PASSWORD
```

Bij de **eerste login** met `ADMIN_USERNAME`/`ADMIN_PASSWORD` wordt je beheerdersaccount aangemaakt in D1. Daarna kan je het wachtwoord in de app wijzigen en `ADMIN_PASSWORD` gerust verwijderen (`npx wrangler secret delete ADMIN_PASSWORD`).

### 3. Eerste deploy

```bash
npm run db:migrate:remote
npm run deploy
```

Je dashboard staat nu op `https://p1-dashboard.<jouw-subdomein>.workers.dev`. Een eigen domein koppel je via *Workers & Pages → p1-dashboard → Settings → Domains & Routes*.

### 4. Automatisch deployen via GitHub Actions

Bij elke push naar `main` doet `.github/workflows/deploy.yml` een build en test, voert de D1-migraties uit en deployt. Voeg in GitHub (*Settings → Secrets and variables → Actions*) toe:

| Secret | Waar te vinden |
|---|---|
| `CLOUDFLARE_API_TOKEN` | dash.cloudflare.com → *My Profile → API Tokens → Create Token* → template **Edit Cloudflare Workers**, en voeg de permissie **Account · D1 · Edit** toe |
| `CLOUDFLARE_ACCOUNT_ID` | rechterkolom op de Workers-overzichtspagina |

De Worker-secrets uit stap 2 blijven bewaard bij elke deploy.

### 5. De agent thuis installeren

Geef je P1-meter eerst een **vast IP-adres** in je router. Daarna, op een toestel dat altijd aan staat (Raspberry Pi, NAS, thuisserver):

```bash
cd agent
npm install
cp .env.example .env

# Koppelen met de P1-meter: druk op de knop van de meter als daarom gevraagd wordt
npm run pair -- --host 192.168.1.50
```

Vul in `.env` de `P1_HOST`, `P1_TOKEN`, (optioneel `P1_SERIAL`), `DASHBOARD_URL` en `AGENT_TOKEN` in en start:

```bash
npm start
```

**Met Docker** (bv. op een Synology):

```bash
cd agent
docker compose up -d --build
docker compose logs -f
```

**Als systemd-service** (Raspberry Pi): zie `agent/p1-agent.service`.

**Batterijstatus op Android/Termux:** installeer Termux:API uit dezelfde bron als Termux. Voer daarna in Termux uit:

```bash
pkg install termux-api
termux-battery-status
```

De agent leest de batterijstatus periodiek uit en toont percentage, laadstatus en temperatuur op *Apparaat*. Standaard gebeurt dit elke 5 minuten (instelbaar via `INFO_INTERVAL_S`).

> Geen meter bij de hand? `npm run simulate` stuurt realistische gesimuleerde data (zonnepanelen, warmtepomp, gas, water). Met `npm run backfill -- --days 30` vul je eerst historiek op.

### 6. Installeren als app op Android

Open het dashboard in **Chrome** → menu **⋮** → **App installeren** (of via het download-icoon in de header / *Instellingen → App & data*). De app opent dan schermvullend, heeft een eigen icoon en snelkoppelingen naar *Live* en *Verbruik*.

## Lokaal ontwikkelen

```bash
cp .dev.vars.example .dev.vars    # vul in (npm run secrets:generate)
npm run db:migrate:local
npm run dev                       # Vue + Worker + lokale D1 op http://localhost:5173

# in een tweede terminal: gesimuleerde meter
cd agent
printf "DASHBOARD_URL=http://localhost:5173\nAGENT_TOKEN=<zelfde als .dev.vars>\n" > .env
npm run backfill -- --days 30 && npm run simulate
```

| Commando | |
|---|---|
| `npm run dev` | dev-server (Vite + Worker in workerd) |
| `npm run build` | typecheck + productiebuild |
| `npm run deploy` | build + deploy naar Cloudflare |
| `npm run db:migrate:local` / `:remote` | D1-migraties |
| `npm run generate-pwa-assets` | PWA-iconen opnieuw genereren uit `public/favicon.svg` |
| `cd agent && npm test` | tests van de agent |

## Beveiliging

- Login met PBKDF2-SHA256-gehashte wachtwoorden, HttpOnly + Secure + SameSite-cookie, sessies die ongeldig worden bij een wachtwoordwijziging, rate-limiting op login (8 pogingen / 15 min), CSRF-header op alle muterende requests.
- Rollen: **beheerder** (alles) en **lezer** (alleen kijken).
- De agent gebruikt een apart `AGENT_TOKEN`; de token van je P1-meter verlaat je thuisnetwerk nooit.
- TLS naar de meter wordt gevalideerd tegen de officiële *HomeWizard Appliance Access CA* (`agent/certs/homewizard-ca.pem`), optioneel met controle van de hostname `appliance/p1dongle/<serial>`.
- Op het gratis Workers-plan (10 ms CPU per request) gebruikt PBKDF2 standaard 10.000 iteraties. Met een betaald plan kan je `PBKDF2_ITERATIONS` in `wrangler.jsonc` verhogen (bv. 100000). Nieuwe hashes gebruiken dan automatisch de nieuwe waarde.

## Projectstructuur

```
├─ src/                 Vue-app (views, componenten, shadcn-vue ui, grafieken)
├─ worker/              Cloudflare Worker (Hono): auth, ingest, data-API, cron
├─ shared/types.ts      gedeelde types (HomeWizard API v2-velden)
├─ migrations/          D1-schema
├─ agent/               lokale Node.js-agent + Dockerfile + simulator
├─ public/              PWA-iconen
└─ .github/workflows/   CI en automatische deploy
```

## Bronnen

- HomeWizard API v2: <https://api-documentation.homewizard.com/docs/v2/authorization>
- Layout en componentstijl: [AdminCN admin template](https://github.com/shadcnstudio/shadcn-nextjs-admincn-admin-template-free) (MIT) door shadcn/studio, geport naar Vue met [shadcn-vue](https://www.shadcn-vue.com)
