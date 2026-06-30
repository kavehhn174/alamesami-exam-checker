import {
  clickLinkMatching,
  dismissCookieBanner,
  sleep,
  waitForNetworkIdle,
  waitForSelectorVisible,
  waitForUrl,
} from './helpers.js';

const EXAM_LIST_PATTERN = /attivitaFormativaPiano-list\.htm/;
const EXAM_LIST_URL =
  'https://almaesami.unibo.it/almaesami/studenti/attivitaFormativaPiano-list.htm';
const WELCOME_URL = 'https://almaesami.unibo.it/almaesami/welcome.htm';

export async function login(page, env, logger) {
  logger.log('  🏠 Opening welcome page...');
  await page.goto(WELCOME_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await dismissCookieBanner(page);

  logger.log('  👤 Clicking student login...');
  await clickLinkMatching(page, /accesso studenti/i);
  await sleep(1000);

  const uniboLogin = await page.$('[aria-label="Enter with UNIBO"], .idp.btnUnibo');
  if (uniboLogin) {
    logger.log('  🎓 Selecting UNIBO credentials...');
    await uniboLogin.click();
    await sleep(1000);
  }

  logger.log('  🔑 Submitting credentials...');
  await waitForSelectorVisible(page, '#userNameInput', 30_000);
  await page.click('#userNameInput', { clickCount: 3 });
  await page.type('#userNameInput', env.ALMAESAMI_USERNAME, { delay: 0 });
  await page.click('#passwordInput', { clickCount: 3 });
  await page.type('#passwordInput', env.ALMAESAMI_PASSWORD, { delay: 0 });
  await page.click('#submitButton');

  logger.log('  📋 Waiting for exam list...');
  await waitForUrl(page, EXAM_LIST_PATTERN, 90_000);
  await waitForNetworkIdle(page, 30_000);
}

export async function ensureExamList(page) {
  if (!EXAM_LIST_PATTERN.test(page.url())) {
    await page.goto(EXAM_LIST_URL, { waitUntil: 'networkidle2', timeout: 60_000 });
  }
}
