import { chromium } from 'playwright';
import { checkSingleExam } from './almaesami/playwright/check-exam.js';
import { login } from './almaesami/playwright/login.js';
import { getConfig } from './config.js';

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

export async function checkExams(env, exams, logger) {
  const config = getConfig(env);

  logger.log('🌐 Launching Playwright Chromium...');
  const browser = await chromium.launch({ headless: config.headless });
  const context = await browser.newContext({
    locale: 'en-GB',
    userAgent: USER_AGENT,
  });
  const page = await context.newPage();

  try {
    logger.log('🔐 Logging in to AlmaEsami...');
    await login(page, env, logger);
    logger.log('✅ Login successful.');

    const results = [];
    for (const exam of exams) {
      logger.log(`📚 Checking: ${exam.courseName} (${exam.examDate})...`);
      results.push(await checkSingleExam(page, exam, env, logger));
    }
    return results;
  } finally {
    await browser.close();
    logger.log('🔒 Browser closed.');
  }
}
