import { getConfig } from '../config.js';
import { getBodyText, normalizeText, sleep, toItalianDate, waitForNetworkIdle } from './helpers.js';
import { ensureExamList } from './login.js';

const FULL_MARKERS = [
  'iscrizione fallita',
  "non ci sono piu' posti disponibili",
  'non ci sono più posti disponibili',
];

const BOOKED_MARKERS = [
  'you are now registered for the appeal',
  'posizione in lista',
  'sei ora iscritto',
  'iscritto all',
];

async function findCourseRowIndex(page, exam) {
  return page.evaluate(
    (courseName, courseCode) => {
      const normalize = (value) => value.toLowerCase().replace(/\s+/g, ' ').trim();
      const needles = [courseName, courseCode].filter(Boolean).map(normalize);
      const rows = [...document.querySelectorAll('tr')].filter((row) => {
        const button = row.querySelector('a.button');
        return button && /^[+-]$/.test(button.textContent.trim());
      });

      for (let index = 0; index < rows.length; index += 1) {
        const cells = rows[index].querySelectorAll('td.colonna');
        const activityCell = cells[2];
        if (!activityCell) continue;
        const haystack = normalize(activityCell.innerText);
        if (needles.some((needle) => haystack.includes(needle))) {
          return index;
        }
      }
      return -1;
    },
    exam.courseName,
    exam.courseCode ?? '',
  );
}

async function expandCourse(page, exam, logger) {
  const rowIndex = await findCourseRowIndex(page, exam);
  if (rowIndex < 0) {
    throw new Error(`Course not found on exam list: ${exam.courseName}`);
  }

  const rowInfo = await page.evaluate((index) => {
    const rows = [...document.querySelectorAll('tr')].filter((row) => {
      const button = row.querySelector('a.button');
      return button && /^[+-]$/.test(button.textContent.trim());
    });
    const row = rows[index];
    const activityCell = row.querySelectorAll('td.colonna')[2];
    const toggle = row.querySelector('a.button');
    return {
      rowText: activityCell?.innerText?.trim() ?? '',
      toggleLabel: toggle?.textContent?.trim() ?? '',
    };
  }, rowIndex);

  if (rowInfo.toggleLabel === '+') {
    logger.log(`  ➕ Expanding ${rowInfo.rowText}...`);
    await page.evaluate((index) => {
      const rows = [...document.querySelectorAll('tr')].filter((row) => {
        const button = row.querySelector('a.button');
        return button && /^[+-]$/.test(button.textContent.trim());
      });
      rows[index].querySelector('a.button').click();
    }, rowIndex);
    await waitForNetworkIdle(page, 30_000);
    await page
      .waitForFunction(
        () => /List of available exams|Elenco prove disponibili/i.test(document.body.innerText),
        { timeout: 15_000 },
      )
      .catch(() => {});
  }
}

async function openConfirmationPage(page, exam, logger) {
  await ensureExamList(page);
  await expandCourse(page, exam, logger);

  const italianDate = toItalianDate(exam.examDate);
  const clicked = await page.evaluate(
    (date, examTime) => {
      const links = [...document.querySelectorAll('a.button')].filter((anchor) =>
        /^(Book|Prenota)$/i.test(anchor.textContent.trim()),
      );

      for (const link of links) {
        const row = link.closest('tr');
        if (!row) continue;
        const rowText = row.innerText;
        if (!rowText.includes(date)) continue;
        if (examTime && !rowText.includes(examTime)) continue;
        link.click();
        return true;
      }
      return false;
    },
    italianDate,
    exam.examTime ?? '',
  );

  if (!clicked) {
    const dateVisible = await page.evaluate((date) => document.body.innerText.includes(date), italianDate);
    if (dateVisible) {
      throw new Error(
        `Session on ${exam.examDate} is listed but has no Book button — registration may be closed`,
      );
    }
    throw new Error(`No session found for ${exam.courseName} on ${exam.examDate}`);
  }

  await page.waitForSelector('#prenota, input[name="_eventId_prenota"]', { timeout: 30_000 });
}

async function returnToExamList(page) {
  const backClicked = await page.evaluate(() => {
    const links = [...document.querySelectorAll('a')];
    const backLink = links.find((anchor) => /^Avanti$/i.test(anchor.textContent.trim()));
    if (!backLink) return false;
    backLink.click();
    return true;
  });

  if (backClicked) {
    await page.waitForFunction(() => /attivitaFormativaPiano-list\.htm/.test(location.href), {
      timeout: 30_000,
    });
    return;
  }

  await ensureExamList(page);
}

function parseBookingResult(bodyText) {
  const normalized = normalizeText(bodyText);

  if (FULL_MARKERS.some((marker) => normalized.includes(marker))) {
    return {
      status: 'full',
      available: false,
      booked: false,
      details: 'No free slots (lista piena)',
    };
  }

  if (BOOKED_MARKERS.some((marker) => normalized.includes(marker))) {
    return {
      status: 'booked',
      available: true,
      booked: true,
      details: 'Successfully registered for the exam',
    };
  }

  return {
    status: 'unknown',
    available: false,
    booked: false,
    details: 'Unexpected page after Prenota — check logs',
  };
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

    await page.click('#prenota, input[name="_eventId_prenota"]');
    await waitForNetworkIdle(page, 30_000);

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
