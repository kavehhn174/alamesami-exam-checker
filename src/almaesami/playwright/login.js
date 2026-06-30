import { EXAM_LIST_PATTERN, EXAM_LIST_URL, WELCOME_URL } from '../shared.js';
import { dismissCookieBanner } from './helpers.js';

export async function login(page, env, logger) {
  logger.log('  🏠 Opening welcome page...');
  await page.goto(WELCOME_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await dismissCookieBanner(page);

  logger.log('  👤 Clicking student login...');
  await page.getByRole('link', { name: /accesso studenti/i }).click();
  await page.waitForLoadState('domcontentloaded');

  const uniboLogin = page.locator('[aria-label="Enter with UNIBO"], .idp.btnUnibo').first();
  if (await uniboLogin.isVisible({ timeout: 15_000 }).catch(() => false)) {
    logger.log('  🎓 Selecting UNIBO credentials...');
    await uniboLogin.click();
    await page.waitForLoadState('domcontentloaded');
  }

  logger.log('  🔑 Submitting credentials...');
  await page.locator('#userNameInput').waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('#userNameInput').fill(env.ALMAESAMI_USERNAME);
  await page.locator('#passwordInput').fill(env.ALMAESAMI_PASSWORD);
  await page.locator('#submitButton').click();

  logger.log('  📋 Waiting for exam list...');
  await page.waitForURL(EXAM_LIST_PATTERN, { timeout: 90_000 });
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
}

export async function ensureExamList(page) {
  if (!EXAM_LIST_PATTERN.test(page.url())) {
    await page.goto(EXAM_LIST_URL, {
      waitUntil: 'networkidle',
      timeout: 60_000,
    });
  }
}
