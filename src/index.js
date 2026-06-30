import cron from 'node-cron';
import express from 'express';
import { createNodeEnv } from './env-node.js';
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

const env = createNodeEnv();
const app = express();
app.use(express.json());

app.get('/', (_req, res) => {
  res.send('AlmaEsami exam checker');
});

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/webhook', async (req, res) => {
  const secret = req.headers['x-telegram-bot-api-secret-token'] ?? '';
  if (!timingSafeEqual(secret, env.WEBHOOK_SECRET ?? '')) {
    return res.status(401).send('Unauthorized');
  }

  const action = await handleTelegramUpdate(env, req.body);
  if (action === 'run-check') {
    runCheck(env).catch((error) => {
      console.error('Webhook-triggered check failed:', error);
    });
  }

  res.send('OK');
});

const port = Number(process.env.PORT ?? 3000);
const checkCron = env.CHECK_CRON ?? '*/5 * * * *';

app.listen(port, () => {
  console.log(`🚀 AlmaEsami checker listening on port ${port}`);
  console.log(`⏰ Scheduling checks with cron: ${checkCron}`);

  if (!cron.validate(checkCron)) {
    console.error(`Invalid CHECK_CRON expression: ${checkCron}`);
    process.exit(1);
  }

  cron.schedule(checkCron, () => {
    runCheck(env).catch((error) => {
      console.error('Scheduled check failed:', error);
    });
  });

  if (env.RUN_ON_START !== 'false') {
    console.log('▶️ Running first check immediately...');
    runCheck(env).catch((error) => {
      console.error('Startup check failed:', error);
    });
  }
});
