import puppeteer from '@cloudflare/puppeteer';
import { checkSingleExam } from './almaesami/puppeteer/check-exam.js';
import { login } from './almaesami/puppeteer/login.js';

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

export async function checkExams(env, exams, logger) {
  logger.log('🌐 Launching Cloudflare browser...');
  const browser = await puppeteer.launch(env.BROWSER, { keep_alive: 600_000 });
  const page = await browser.newPage();

  try {
    await page.setUserAgent(USER_AGENT);
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-GB,en;q=0.9' });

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
