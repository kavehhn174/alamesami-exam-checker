import defaultExams from '../exams.json';

export function getConfig(env) {
  return {
    dryRun: env.DRY_RUN === 'true',
    headless: env.HEADLESS !== 'false',
    telegramChatId: env.TELEGRAM_CHAT_ID,
    telegramBotToken: env.TELEGRAM_BOT_TOKEN,
  };
}

export function loadExams(env) {
  const raw = env.EXAMS_JSON;
  const exams = raw ? JSON.parse(raw) : defaultExams;

  if (!Array.isArray(exams) || exams.length === 0) {
    throw new Error('Exams config must contain at least one exam entry');
  }

  return exams;
}

export function requireEnv(env, name) {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function validateEnv(env, { requireWebhook = true } = {}) {
  requireEnv(env, 'TELEGRAM_BOT_TOKEN');
  requireEnv(env, 'TELEGRAM_CHAT_ID');
  requireEnv(env, 'ALMAESAMI_USERNAME');
  requireEnv(env, 'ALMAESAMI_PASSWORD');
  if (requireWebhook) {
    requireEnv(env, 'WEBHOOK_SECRET');
  }
}
