#!/usr/bin/env node

/**
 * Register the Telegram webhook for this Worker.
 *
 * Usage:
 *   TELEGRAM_BOT_TOKEN=... WEBHOOK_URL=https://your-worker.workers.dev/webhook WEBHOOK_SECRET=... npm run set-webhook
 */

const token = process.env.TELEGRAM_BOT_TOKEN;
const webhookUrl = process.env.WEBHOOK_URL;
const secret = process.env.WEBHOOK_SECRET;

if (!token || !webhookUrl || !secret) {
  console.error('Required env vars: TELEGRAM_BOT_TOKEN, WEBHOOK_URL, WEBHOOK_SECRET');
  process.exit(1);
}

const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ['message'],
    drop_pending_updates: true,
  }),
});

const result = await response.json();
if (!result.ok) {
  console.error('Failed to set webhook:', result);
  process.exit(1);
}

console.log('Webhook registered:', webhookUrl);
console.log(result);
