import { EXAM_LIST_PATTERN, EXAM_LIST_URL, WELCOME_URL } from '../shared.js';
import {
  clickLinkMatching,
  clickSelectorIfPresent,
  dismissCookieBanner,
  fillCredentials,
  sleep,
  waitForNetworkIdle,
  waitForUrl,
} from './helpers.js';

const TRANSIENT_LOGIN_ERRORS = /execution context was destroyed|navigation|target closed|detached frame/i;

async function runLoginSteps(page, env, logger) {
  logger.log('  🏠 Opening welcome page...');
  await page.goto(WELCOME_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await dismissCookieBanner(page);

  logger.log('  👤 Clicking student login...');
  await clickLinkMatching(page, /accesso studenti/i);

  const selectedUnibo = await clickSelectorIfPresent(
    page,
    '[aria-label="Enter with UNIBO"], .idp.btnUnibo',
    15_000,
  );
  if (selectedUnibo) {
    logger.log('  🎓 Selecting UNIBO credentials...');
  }

  logger.log('  🔑 Submitting credentials...');
  await fillCredentials(page, env.ALMAESAMI_USERNAME, env.ALMAESAMI_PASSWORD);

  logger.log('  📋 Waiting for exam list...');
  await waitForUrl(page, EXAM_LIST_PATTERN, 90_000);
  await waitForNetworkIdle(page, 30_000);
}

export async function login(page, env, logger) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      if (attempt > 1) {
        logger.log(`  🔁 Retrying login (attempt ${attempt}/${maxAttempts})...`);
        await page.goto(WELCOME_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 }).catch(() => {});
        await sleep(1500 * attempt);
      }
      await runLoginSteps(page, env, logger);
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isTransient = TRANSIENT_LOGIN_ERRORS.test(message);
      if (!isTransient || attempt === maxAttempts) {
        throw error;
      }
      logger.log(`  ⚠️ Login interrupted by navigation, retrying...`);
    }
  }
}

export async function ensureExamList(page) {
  if (!EXAM_LIST_PATTERN.test(page.url())) {
    await page.goto(EXAM_LIST_URL, { waitUntil: 'networkidle2', timeout: 60_000 });
  }
}
