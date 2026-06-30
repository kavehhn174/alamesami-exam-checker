# AlmaEsami Exam Checker (Cloudflare Workers)

Serverless version of [almaesami-exam-free-checker](../almaesami-exam-free-checker) that runs on **Cloudflare Workers** with:

- **Telegram webhook mode** (no long-polling process)
- **Cron Triggers** for scheduled checks (default: every 5 minutes)
- **Dual browser backends** — Cloudflare Browser Rendering or local Playwright
- **Workers KV** for persistent state and check locking

Same behavior as the original: logs into AlmaEsami, checks configured exams, clicks **Prenota** when a slot is free, sends Telegram alerts, and stops after a successful booking.

## One-click deploy (recommended)

The fastest way to go from zero to a live bot:

| Platform | Command |
|----------|---------|
| **Linux / macOS** | `./deploy.sh` |
| **Windows** | `deploy.bat` |

The script handles everything end-to-end:

1. Installs **Node.js 18+** if missing (Linux package managers, Homebrew, or Windows `winget`)
2. Runs `npm install` (includes Wrangler)
3. Creates `.env` from `.dev.vars.example` if needed (or copies from `../almaesami-exam-free-checker/.env`)
4. Opens **Cloudflare login** via `wrangler login` if you are not authenticated yet
5. Creates the **KV namespace** and updates `wrangler.jsonc` if needed
6. Generates `WEBHOOK_SECRET` if blank and uploads all secrets from `.env`
7. Deploys the Worker with `npx wrangler deploy`
8. Verifies the Worker is live, then registers the **Telegram webhook**

The window stays open when finished so you can read the output (`pause` on Windows, Enter prompt on Linux/macOS in an interactive terminal).

### Before you run it

1. Edit `exams.json` with the exams you want to monitor.
2. Fill in `.env` (or let the script create it and run again after editing):

```bash
cp .dev.vars.example .env
```

Required values in `.env`:

| Variable | Description |
|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | From [@BotFather](https://t.me/BotFather) |
| `TELEGRAM_CHAT_ID` | From [@userinfobot](https://t.me/userinfobot) |
| `ALMAESAMI_USERNAME` | UniBo email |
| `ALMAESAMI_PASSWORD` | UniBo password |
| `WEBHOOK_SECRET` | Optional — auto-generated on first deploy |

After deploy, send `/start` to your bot to confirm it responds.

## Browser backends

| Mode | Where | Engine | Set via |
|------|-------|--------|---------|
| **cloudflare** | Worker / `wrangler dev` | `@cloudflare/puppeteer` + Browser Rendering binding | `BROWSER_MODE=cloudflare` (default on Workers) |
| **playwright** | Local Node.js | Playwright Chromium | `BROWSER_MODE=playwright` (default without `BROWSER` binding) |

`BROWSER_MODE=auto` (default locally) picks **cloudflare** when the `BROWSER` binding is present, otherwise **playwright**.

Cloudflare Browser Rendering is available on the **Workers free tier** (with usage limits). Use Playwright locally when you want a free, fully local browser with no Cloudflare session billing.

## Manual setup

Use this if you prefer step-by-step control instead of the deploy scripts.

### Prerequisites

- [Cloudflare account](https://dash.cloudflare.com/sign-up)
- Node.js 18+
- Telegram bot token and chat ID
- UniBo / AlmaEsami student credentials

### 1. Install dependencies

```bash
npm install
npx wrangler login
```

### 2. Configure exams

Edit `exams.json`:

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

### 3. Create KV namespace (first deploy only)

```bash
npx wrangler kv namespace create STATE
```

Copy the returned `id` into `wrangler.jsonc` → `kv_namespaces[0].id`, or let `deploy-setup.js` do this automatically.

### 4. Set secrets

```bash
# Upload everything from .env in one step:
node scripts/deploy-setup.js --prepare
```

Or set secrets individually:

```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put ALMAESAMI_USERNAME
npx wrangler secret put ALMAESAMI_PASSWORD
npx wrangler secret put WEBHOOK_SECRET
```

### 5. Deploy and register webhook

```bash
npm run deploy
node scripts/deploy-setup.js --register-webhook
```

Or register the webhook manually:

```bash
WEBHOOK_URL=https://almaesami-exam-checker.<subdomain>.workers.dev/webhook \
WEBHOOK_SECRET=<same secret as in .env> \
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
cp .dev.vars.example .env
# fill in ALMAESAMI_* and TELEGRAM_* (webhook secret not required for local runs)

npm run check-local
```

Options via `.env` or environment:

| Variable | Default | Description |
|----------|---------|-------------|
| `BROWSER_MODE` | `playwright` | Force local Playwright |
| `HEADLESS` | `true` | `false` opens a visible browser |
| `DRY_RUN` | `false` | Stop before clicking Prenota |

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
| `WEBHOOK_SECRET` | Production | auto-generated | Validates `X-Telegram-Bot-Api-Secret-Token` |
| `BROWSER_MODE` | No | `auto` | `cloudflare`, `playwright`, or `auto` |
| `DRY_RUN` | No | `false` | Stop before clicking Prenota |
| `HEADLESS` | No | `true` | Playwright headless mode (local only) |
| `EXAMS_JSON` | No | `exams.json` | JSON array of exams at runtime |

Cron schedule is configured in `wrangler.jsonc` → `triggers.crons` (default: `*/5 * * * *`).

For local development with `wrangler dev`, copy `.dev.vars.example` to `.dev.vars` (Wrangler's local secrets file) or use `.env` with the deploy scripts.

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
deploy.sh                  # One-click deploy (Linux/macOS)
deploy.bat                 # One-click deploy (Windows)
scripts/
  deploy-setup.js          # KV, secrets, health check, webhook registration
  set-webhook.js           # Register Telegram webhook manually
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
wrangler.jsonc             # Worker config (KV, cron, browser binding)
```

## npm scripts

| Script | Description |
|--------|-------------|
| `npm run deploy` | Deploy Worker to Cloudflare |
| `npm run deploy:all` | Run `deploy.sh` (Linux/macOS) |
| `npm run dev` | Local Wrangler dev server |
| `npm run tail` | Stream live Worker logs |
| `npm run check-local` | One-shot local Playwright check |
| `npm run set-webhook` | Register Telegram webhook manually |

## Troubleshooting

- **Bot does not respond / webhook 404**: the Worker may not be deployed even if secrets were uploaded. Run `deploy.bat` or `deploy.sh` again, or `npm run deploy` manually. Confirm `https://<your-worker>.workers.dev/` returns `AlmaEsami exam checker (webhook mode)`.
- **401 on /webhook**: `WEBHOOK_SECRET` mismatch between Worker secret and Telegram webhook. Re-run deploy or `node scripts/deploy-setup.js --register-webhook`.
- **Browser launch fails (Worker)**: ensure Browser Rendering is enabled and the `browser` binding is in `wrangler.jsonc`.
- **Playwright not found**: run `npx playwright install chromium`.
- **Checks skipped**: another check may still be running (10-minute lock TTL), or the checker was stopped after a booking.
- **View logs**: `npm run tail`.
- **Headless / CI deploy**: set `CLOUDFLARE_API_TOKEN` instead of using `wrangler login`.

## License

Same as the parent project.
