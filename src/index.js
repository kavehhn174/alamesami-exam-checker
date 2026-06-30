import { runCheck } from './check-runner.js';
import { handleTelegramUpdate } from './telegram.js';

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function verifyWebhookSecret(request, env) {
  const secret = request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
  return timingSafeEqual(secret, env.WEBHOOK_SECRET);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/' && request.method === 'GET') {
      return new Response('AlmaEsami exam checker (webhook mode)', { status: 200 });
    }

    if (url.pathname === '/webhook' && request.method === 'POST') {
      if (!verifyWebhookSecret(request, env)) {
        return new Response('Unauthorized', { status: 401 });
      }

      const update = await request.json();
      const action = await handleTelegramUpdate(env, update);

      if (action === 'run-check') {
        ctx.waitUntil(
          runCheck(env).catch((error) => {
            console.error('Webhook-triggered check failed:', error);
          }),
        );
      }

      return new Response('OK');
    }

    return new Response('Not Found', { status: 404 });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      runCheck(env).catch((error) => {
        console.error('Scheduled check failed:', error);
      }),
    );
  },
};
