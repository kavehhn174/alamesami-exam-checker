import { getConfig } from '../../config.js';
import { normalizeText, parseBookingResult, toItalianDate } from '../shared.js';
import { getBodyText } from './helpers.js';
import { ensureExamList } from './login.js';

function matchesCourse(rowText, exam) {
  const haystack = normalizeText(rowText);
  const needles = [exam.courseName, exam.courseCode].filter(Boolean).map(normalizeText);
  return needles.some((needle) => haystack.includes(needle));
}

async function expandCourse(page, exam, logger) {
  const courseRows = page.locator('tr').filter({
    has: page.locator('a.button').filter({ hasText: /^[+-]$/ }),
  });
  const count = await courseRows.count();

  for (let i = 0; i < count; i += 1) {
    const row = courseRows.nth(i);
    const activityCell = row.locator('td.colonna').nth(2);
    const rowText = await activityCell.innerText();
    if (!matchesCourse(rowText, exam)) continue;

    const toggle = row.locator('a.button').filter({ hasText: /^[+-]$/ }).first();
    const toggleLabel = (await toggle.innerText()).trim();
    if (toggleLabel === '+') {
      logger.log(`  ➕ Expanding ${rowText.trim()}...`);
      await toggle.click();
      await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
      await page
        .getByText(/List of available exams|Elenco prove disponibili/i)
        .waitFor({ state: 'visible', timeout: 15_000 })
        .catch(() => {});
    }

    return row;
  }

  throw new Error(`Course not found on exam list: ${exam.courseName}`);
}

async function openConfirmationPage(page, exam, logger) {
  await ensureExamList(page);
  await expandCourse(page, exam, logger);

  const italianDate = toItalianDate(exam.examDate);
  const bookLinks = page.locator('a.button').filter({ hasText: /^Book$|^Prenota$/i });
  const linkCount = await bookLinks.count();

  for (let i = 0; i < linkCount; i += 1) {
    const link = bookLinks.nth(i);
    const row = link.locator('xpath=ancestor::tr[1]');
    const rowText = await row.innerText();

    if (!rowText.includes(italianDate)) continue;
    if (exam.examTime && !rowText.includes(exam.examTime)) continue;

    await link.click();
    await page.waitForSelector('#prenota, input[name="_eventId_prenota"]', { timeout: 30_000 });
    return;
  }

  const dateVisible = await page.getByText(italianDate).first().isVisible().catch(() => false);
  if (dateVisible) {
    throw new Error(
      `Session on ${exam.examDate} is listed but has no Book button — registration may be closed`,
    );
  }

  throw new Error(`No session found for ${exam.courseName} on ${exam.examDate}`);
}

async function returnToExamList(page) {
  const backLink = page.getByRole('link', { name: /^Avanti$/i });
  if (await backLink.isVisible({ timeout: 5000 }).catch(() => false)) {
    await backLink.click();
    await page.waitForURL(/attivitaFormativaPiano-list\.htm/, { timeout: 30_000 });
    return;
  }

  await ensureExamList(page);
}

export async function checkSingleExam(page, exam, env, logger) {
  const config = getConfig(env);

  try {
    logger.log('  📅 Expanding course and opening session...');
    await openConfirmationPage(page, exam, logger);

    if (config.dryRun) {
      logger.log('  🧪 Dry run — stopping before Prenota.');
      await returnToExamList(page);
      return {
        examId: exam.id,
        courseName: exam.courseName,
        examDate: exam.examDate,
        status: 'dry-run',
        available: false,
        booked: false,
        details: 'Reached confirmation page without clicking Prenota (dry run)',
      };
    }

    await page.locator('#prenota, input[name="_eventId_prenota"]').click();
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});

    const result = parseBookingResult(await getBodyText(page));
    await returnToExamList(page);

    return {
      examId: exam.id,
      courseName: exam.courseName,
      examDate: exam.examDate,
      ...result,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (config.headless === false || env.DEBUG_SCREENSHOT === 'true') {
      const { mkdirSync } = await import('node:fs');
      mkdirSync('./data', { recursive: true });
      await page.screenshot({ path: './data/last-check-error.png', fullPage: true }).catch(() => {});
      logger.log('  📸 Saved debug screenshot to data/last-check-error.png');
    }

    await returnToExamList(page).catch(() => {});

    return {
      examId: exam.id,
      courseName: exam.courseName,
      examDate: exam.examDate,
      status: 'error',
      available: false,
      booked: false,
      details: message,
    };
  }
}
