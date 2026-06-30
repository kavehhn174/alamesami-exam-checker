import puppeteer from '@cloudflare/puppeteer';
import { checkSingleExam } from './almaesami/puppeteer/check-exam.js';
import { login } from './almaesami/puppeteer/login.js';
import { sleep } from './almaesami/puppeteer/helpers.js';

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const TRANSIENT_BROWSER_ERRORS =
  /unable to connect to existing session|not ready yet|cannot read properties of null|detached frame|execution context was destroyed|frame was detached/i;

async function launchBrowser(binding, logger) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      if (attempt > 1) {
        logger.log(`  🔁 Retrying browser launch (${attempt}/${maxAttempts})...`);
        await sleep(2000 * attempt);
      }

      return await puppeteer.launch(binding);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!TRANSIENT_BROWSER_ERRORS.test(message) || attempt === maxAttempts) {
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
  const maxRuns = 2;

  for (let run = 1; run <= maxRuns; run += 1) {
    if (run > 1) {
      logger.log('  🔁 Restarting browser after failed check...');
      await sleep(3000);
    }

    logger.log('🌐 Launching Cloudflare browser...');
    const browser = await launchBrowser(env.BROWSER, logger);
    let page = null;

    try {
      logger.log('🔐 Logging in to AlmaEsami...');
      page = await login(browser, env, logger, USER_AGENT);
      logger.log('✅ Login successful.');

      const results = [];
      for (const exam of exams) {
        logger.log(`📚 Checking: ${exam.courseName} (${exam.examDate})...`);
        results.push(await checkSingleExam(page, exam, env, logger));
      }
      return results;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isTransient = TRANSIENT_BROWSER_ERRORS.test(message);
      if (!isTransient || run === maxRuns) {
        throw error;
      }
      logger.log(`  ⚠️ Check interrupted (${message}), retrying...`);
    } finally {
      await page?.close().catch(() => {});
      await closeBrowser(browser, logger);
    }
  }

  throw new Error('Check failed after browser retries');
}
