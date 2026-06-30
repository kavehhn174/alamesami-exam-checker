# AlmaEsami Exam Checker (Cloudflare Workers)

Serverless version of [almaesami-exam-free-checker](../almaesami-exam-free-checker) that runs on **Cloudflare Workers** with:

- **Telegram webhook mode** (no long-polling process)
- **Cron Triggers** for scheduled checks (default: every 5 minutes)
- **Browser Rendering** via `@cloudflare/puppeteer` for AlmaEsami login and booking
- **Workers KV** for persistent state and check locking

Same behavior as the original: logs into AlmaEsami, checks configured exams, clicks **Prenota** when a slot is free, sends Telegram alerts, and stops after a successful booking.

## Prerequisites

- [Cloudflare account](https://dash.cloudflare.com/sign-up) with Workers paid plan (Browser Rendering requires paid Workers)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/) authenticated (`wrangler login`)
- Telegram bot token from [@BotFather](https://t.me/BotFather)
- Your Telegram chat ID from [@userinfobot](https://t.me/userinfobot)
- UniBo / AlmaEsami student credentials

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

## Local development

```bash
cp .dev.vars.example .dev.vars
# fill in credentials

npm run dev
```

Trigger a scheduled check locally:

```bash
curl "http://localhost:8787/cdn-cgi/handler/scheduled"
```

Browser Rendering in local dev uses Cloudflare's remote browser. You may need a paid plan and `wrangler login`.

For visible browser debugging:

```bash
X_BROWSER_HEADFUL=true npm run dev
```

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
| `WEBHOOK_SECRET` | Yes | — | Validates `X-Telegram-Bot-Api-Secret-Token` |
| `DRY_RUN` | No | `false` | Stop before clicking Prenota |
| `EXAMS_JSON` | No | `exams.json` | JSON array of exams at runtime |

Cron schedule is configured in `wrangler.jsonc` → `triggers.crons` (default: `*/5 * * * *`).

## Architecture

```
Telegram ──POST /webhook──► Worker ──► Browser Rendering (Puppeteer)
                              │
Cron Trigger ──scheduled──►   ├──► AlmaEsami login + booking
                              │
                              └──► KV (state, lock, stopped flag)
```

## Differences from the Node.js version

| | Node.js (`exam-free-checker`) | Workers (`exam-checker-webhook`) |
|---|---|---|
| Runtime | Long-lived Node process | Serverless Worker |
| Telegram | Long polling (Telegraf) | Webhook |
| Scheduling | `node-cron` | Cloudflare Cron Triggers |
| Browser | Playwright (local Chromium) | `@cloudflare/puppeteer` (Browser Rendering) |
| State | `data/state.json` | Workers KV |
| Stop after booking | `process.exit(0)` | KV flag `checker:stopped` |

## Costs

- **Workers**: free tier covers light usage; cron + browser sessions may need paid plan
- **Browser Rendering**: billed per browser session minute — see [Cloudflare pricing](https://developers.cloudflare.com/browser-rendering/platform/pricing/)

## Troubleshooting

- **401 on /webhook**: `WEBHOOK_SECRET` mismatch between Worker secret and `set-webhook` script
- **Browser launch fails**: ensure Browser Rendering is enabled on your account and `browser` binding is in `wrangler.jsonc`
- **Checks skipped**: another check may still be running (10-minute lock TTL), or checker was stopped after a booking
- **View logs**: `npm run tail`

## License

Same as the parent project.
