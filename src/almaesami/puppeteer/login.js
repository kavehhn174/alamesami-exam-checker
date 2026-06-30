import { EXAM_LIST_PATTERN, EXAM_LIST_URL, WELCOME_URL } from '../shared.js';
import {
  dismissCookieBanner,
  fillCredentials,
  gotoSettled,
  navigateMatchingLink,
  selectUniboLogin,
  sleep,
  waitForNetworkIdle,
  waitForSelectorVisible,
  waitForUrl,
} from './helpers.js';

const STUDENT_HOME_URL = 'https://almaesami.unibo.it/almaesami/studenti/home.htm';

const TRANSIENT_LOGIN_ERRORS =
  /execution context was destroyed|navigation|target closed|detached frame|frame was detached/i;

async function preparePage(browser, userAgent) {
  const page = await browser.newPage();
  await page.setUserAgent(userAgent);
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-GB,en;q=0.9' });
  return page;
}

async function runLoginSteps(page, env, logger) {
  logger.log('  🏠 Opening welcome page...');
  await gotoSettled(page, WELCOME_URL);
  await dismissCookieBanner(page);

  logger.log('  👤 Opening student login...');
  try {
    await navigateMatchingLink(page, /accesso studenti/i, STUDENT_HOME_URL);
  } catch {
    await gotoSettled(page, STUDENT_HOME_URL);
  }

  const onCredentialsPage = await page
    .waitForSelector('#userNameInput', { visible: true, timeout: 5_000 })
    .then((handle) => {
      handle?.dispose();
      return true;
    })
    .catch(() => false);

  if (!onCredentialsPage) {
    const selectedUnibo = await selectUniboLogin(page);
    if (selectedUnibo) {
      logger.log('  🎓 Selecting UNIBO credentials...');
    }
  }

  logger.log('  🔑 Submitting credentials...');
  await fillCredentials(page, env.ALMAESAMI_USERNAME, env.ALMAESAMI_PASSWORD);

  logger.log('  📋 Waiting for exam list...');
  await waitForUrl(page, EXAM_LIST_PATTERN, 90_000);
  await waitForNetworkIdle(page, 30_000);
}

export async function login(browser, env, logger, userAgent) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const page = await preparePage(browser, userAgent);

    try {
      if (attempt > 1) {
        logger.log(`  🔁 Retrying login (attempt ${attempt}/${maxAttempts})...`);
        await sleep(2000 * attempt);
      }

      await runLoginSteps(page, env, logger);
      return page;
    } catch (error) {
      await page.close().catch(() => {});

      const message = error instanceof Error ? error.message : String(error);
      const isTransient = TRANSIENT_LOGIN_ERRORS.test(message);
      if (!isTransient || attempt === maxAttempts) {
        throw error;
      }

      logger.log(`  ⚠️ Login interrupted (${message}), retrying with a fresh page...`);
    }
  }

  throw new Error('Login failed after retries');
}

export async function ensureExamList(page) {
  if (!EXAM_LIST_PATTERN.test(page.url())) {
    await gotoSettled(page, EXAM_LIST_URL, 60_000);
  }
}
