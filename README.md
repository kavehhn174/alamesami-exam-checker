# AlmaEsami Exam Checker (Cloudflare Workers)

Serverless version of [almaesami-exam-free-checker](../almaesami-exam-free-checker) that runs on **Cloudflare Workers** with:

- **Telegram webhook mode** (no long-polling process)
- **Cron Triggers** for scheduled checks (default: every 5 minutes)
- **Dual browser backends** — Cloudflare Browser Rendering or local Playwright
- **Workers KV** for persistent state and check locking

Same behavior as the original: logs into AlmaEsami, checks configured exams, clicks **Prenota** when a slot is free, sends Telegram alerts, and stops after a successful booking.

## Browser backends

| Mode | Where | Engine | Set via |
|------|-------|--------|---------|
| **cloudflare** | Worker / `wrangler dev` | `@cloudflare/puppeteer` + Browser Rendering binding | `BROWSER_MODE=cloudflare` (default on Workers) |
| **playwright** | Local Node.js | Playwright Chromium | `BROWSER_MODE=playwright` (default without `BROWSER` binding) |

`BROWSER_MODE=auto` (default locally) picks **cloudflare** when the `BROWSER` binding is present, otherwise **playwright**.

Cloudflare Browser Rendering is available on the **Workers free tier** (with usage limits). Use Playwright locally when you want a free, fully local browser with no Cloudflare session billing.

## Prerequisites

- [Cloudflare account](https://dash.cloudflare.com/sign-up)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/) authenticated (`wrangler login`)
- Telegram bot token from [@BotFather](https://t.me/BotFather)
- Your Telegram chat ID from [@userinfobot](https://t.me/userinfobot)
- UniBo / AlmaEsami student credentials

For local Playwright runs: Node.js 18+ and Chromium (`npm install` runs `playwright install chromium`).

## Setup

### 1. Install dependencies

```bash
cd almaesami-exam-checker-webhook
npm install
```

### 2. Configure exams

Edit `exams.json` (same format as the original project):

```json
[
  {
    "id": "cdmo-2026-07-07",
    "courseCode": "91762",
    "courseName": "COMBINATORIAL DECISION MAKING AND OPTIMIZATION",
    "examDate": "2026-07-07",
    "examTime": "09:00"
  }
]
```

Alternatively, set `EXAMS_JSON` as a Worker secret with the full JSON array.

### 3. Create KV namespace

```bash
wrangler kv namespace create STATE
```

Copy the returned `id` into `wrangler.jsonc` → `kv_namespaces[0].id` (replace `REPLACE_WITH_KV_NAMESPACE_ID`).

### 4. Set secrets

For local development, copy the example vars file:

```bash
cp .dev.vars.example .dev.vars
# Edit .dev.vars with your values
```

For production, set secrets via Wrangler:

```bash
wrangler secret put TELEGRAM_BOT_TOKEN
wrangler secret put TELEGRAM_CHAT_ID
wrangler secret put ALMAESAMI_USERNAME
wrangler secret put ALMAESAMI_PASSWORD
wrangler secret put WEBHOOK_SECRET   # e.g. openssl rand -hex 32
```

Optional:

```bash
wrangler secret put EXAMS_JSON   # override bundled exams.json
```

### 5. Deploy

```bash
npm run deploy
```

Note the Worker URL (e.g. `https://almaesami-exam-checker.<subdomain>.workers.dev`).

### 6. Register Telegram webhook

```bash
WEBHOOK_URL=https://almaesami-exam-checker.<subdomain>.workers.dev/webhook \
WEBHOOK_SECRET=<same secret as above> \
TELEGRAM_BOT_TOKEN=<your token> \
npm run set-webhook
```

## Running checks

### Cloudflare Worker (production / wrangler dev)

Uses Browser Rendering automatically (`BROWSER_MODE=cloudflare`).

```bash
npm run dev
```

Trigger a scheduled check locally:

```bash
curl "http://localhost:8787/cdn-cgi/handler/scheduled"
```

For visible browser debugging with Cloudflare's remote browser:

```bash
X_BROWSER_HEADFUL=true npm run dev
```

### Local Playwright (no Worker, no Cloudflare browser)

Runs a single check with local Chromium. State is stored in `data/state.json`.

```bash
cp .dev.vars.example .dev.vars
# fill in ALMAESAMI_* and TELEGRAM_* (webhook secret not required)

npm run check-local
```

Options via `.dev.vars` or environment:

| Variable | Default | Description |
|----------|---------|-------------|
| `BROWSER_MODE` | `playwright` | Force local Playwright |
| `HEADLESS` | `true` | `false` opens a visible browser |
| `DRY_RUN` | `false` | Stop before clicking Prenota |
| `DEBUG_SCREENSHOT` | — | Save `data/last-check-error.png` on errors |

## Telegram commands

| Command | Description |
|---------|-------------|
| `/start` | Welcome message and command list |
| `/status` | Last check results per exam |
| `/check` | Run a check immediately |

Only messages from `TELEGRAM_CHAT_ID` are accepted.

## Environment variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `TELEGRAM_BOT_TOKEN` | Yes | — | Bot token from BotFather |
| `TELEGRAM_CHAT_ID` | Yes | — | Your Telegram user/chat ID |
| `ALMAESAMI_USERNAME` | Yes | — | UniBo email/username |
| `ALMAESAMI_PASSWORD` | Yes | — | UniBo password |
| `WEBHOOK_SECRET` | Worker only | — | Validates `X-Telegram-Bot-Api-Secret-Token` |
| `BROWSER_MODE` | No | `auto` | `cloudflare`, `playwright`, or `auto` |
| `DRY_RUN` | No | `false` | Stop before clicking Prenota |
| `HEADLESS` | No | `true` | Playwright headless mode (local only) |
| `EXAMS_JSON` | No | `exams.json` | JSON array of exams at runtime |

Cron schedule is configured in `wrangler.jsonc` → `triggers.crons` (default: `*/5 * * * *`).

## Architecture

```
Telegram ──POST /webhook──► Worker ──► Browser Rendering (Puppeteer)
                              │
Cron Trigger ──scheduled──►   ├──► AlmaEsami login + booking
                              │
                              └──► KV (state, lock, stopped flag)

Local Node (npm run check-local) ──► Playwright Chromium ──► data/state.json
```

## Project layout

```
src/
  index.js                 # Worker entry (webhook + cron)
  run-local.js             # Local Playwright one-shot check
  checker.js               # Worker browser router (cloudflare only)
  checker-cloudflare.js    # @cloudflare/puppeteer
  checker-playwright.js    # Playwright Chromium
  almaesami/
    shared.js              # Shared parsing + constants
    puppeteer/             # Browser Rendering automation
    playwright/            # Local Playwright automation
```

## Troubleshooting

- **401 on /webhook**: `WEBHOOK_SECRET` mismatch between Worker secret and `set-webhook` script
- **Browser launch fails (Worker)**: ensure Browser Rendering is enabled and `browser` binding is in `wrangler.jsonc`
- **Playwright not found**: run `npx playwright install chromium`
- **Checks skipped**: another check may still be running (10-minute lock TTL), or checker was stopped after a booking
- **View logs**: `npm run tail`

## License

Same as the parent project.
