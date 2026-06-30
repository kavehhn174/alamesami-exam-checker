import puppeteer from '@cloudflare/puppeteer';
import { checkSingleExam } from './almaesami/puppeteer/check-exam.js';
import { login } from './almaesami/puppeteer/login.js';
import { sleep } from './almaesami/puppeteer/helpers.js';

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const SESSION_LAUNCH_ERRORS =
  /unable to connect to existing session|not ready yet|cannot read properties of null/i;

async function launchBrowser(binding, logger) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      if (attempt > 1) {
        logger.log(`  🔁 Retrying browser launch (${attempt}/${maxAttempts})...`);
        await sleep(2000 * attempt);
      }

      // Fresh session per check — avoid reusing stale keep_alive sessions after failures.
      return await puppeteer.launch(binding);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!SESSION_LAUNCH_ERRORS.test(message) || attempt === maxAttempts) {
        throw error;
      }
      logger.log('  ⚠️ Browser session not ready, launching again...');
    }
  }

  throw new Error('Failed to launch browser after retries');
}

async function closeBrowser(browser, logger) {
  try {
    await browser.close();
    logger.log('🔒 Browser closed.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn('Browser close failed:', message);
  }
}

export async function checkExams(env, exams, logger) {
  logger.log('🌐 Launching Cloudflare browser...');
  const browser = await launchBrowser(env.BROWSER, logger);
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
    await closeBrowser(browser, logger);
  }
}
