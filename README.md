# AlmaEsami Exam Checker (Heroku)

Monitors AlmaEsami exam slots and books automatically when a seat opens. Runs on **Heroku** with:

- **Telegram webhook** for bot commands
- **node-cron** for scheduled checks (default: every 5 minutes)
- **Playwright** for browser automation

## Prerequisites

- [Heroku account](https://signup.heroku.com/)
- Telegram bot token from [@BotFather](https://t.me/BotFather)
- Your Telegram chat ID from [@userinfobot](https://t.me/userinfobot)
- UniBo / AlmaEsami student credentials

## Local setup

```bash
npm install
cp .env.example .env
# Edit .env with your values
npm start
```

One-shot check without starting the server:

```bash
npm run check-once
```

## Deploy to Heroku

```bash
heroku create your-app-name --region eu
heroku buildpacks:add heroku/nodejs
heroku buildpacks:add --index 2 https://github.com/mxschmitt/heroku-playwright-buildpack

heroku config:set \
  TELEGRAM_BOT_TOKEN=... \
  TELEGRAM_CHAT_ID=... \
  ALMAESAMI_USERNAME=... \
  ALMAESAMI_PASSWORD=... \
  WEBHOOK_SECRET=... \
  DRY_RUN=false \
  HEADLESS=true \
  CHECK_CRON="*/5 * * * *" \
  RUN_ON_START=true

git push heroku main
```

Register the Telegram webhook:

```bash
WEBHOOK_URL=https://your-app-name.herokuapp.com/webhook \
WEBHOOK_SECRET=... \
TELEGRAM_BOT_TOKEN=... \
npm run set-webhook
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
| `CHECK_CRON` | No | `*/5 * * * *` | Cron schedule for checks |
| `DRY_RUN` | No | `false` | Stop before clicking Prenota |
| `HEADLESS` | No | `true` | Playwright headless mode |
| `RUN_ON_START` | No | `true` | Run a check when the server starts |

## Project layout

```
src/
  index.js              # Express server (webhook + cron)
  run-local.js          # Local one-shot check
  check-runner.js       # Check orchestration
  checker.js            # Playwright browser automation
  almaesami/playwright/ # AlmaEsami login + booking flow
```

## License

Same as the parent project.
