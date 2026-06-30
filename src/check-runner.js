import { checkExams as checkExamsDefault } from './checker.js';
import { browserModeLabel, getBrowserMode } from './browser/mode.js';
import { createConsoleLogger, createTelegramLogger, sendBookingAlert, sendErrorAlert } from './telegram.js';
import { loadExams, validateEnv } from './config.js';
import { formatExamResult } from './message-format.js';
import {
  isCheckerStopped,
  releaseCheckLock,
  shouldNotifyBooking,
  stopChecker,
  tryAcquireCheckLock,
  updateExamState,
} from './state.js';

export async function runCheck(
  env,
  { streamToTelegram = true, checkExams = checkExamsDefault, requireWebhook = true } = {},
) {
  validateEnv(env, { requireWebhook });
  const browserMode = getBrowserMode(env);
  console.log(`Browser backend: ${browserModeLabel(browserMode)}`);

  if (await isCheckerStopped(env)) {
    console.log('Checker is stopped after a successful booking.');
    return { skipped: true, reason: 'stopped' };
  }

  if (!(await tryAcquireCheckLock(env))) {
    const message = `⏭️ [${new Date().toISOString()}] Skipping check — previous check still running.`;
    console.log(message);
    if (streamToTelegram) {
      const { sendMessage } = await import('./telegram.js');
      await sendMessage(env, message).catch(() => {});
    }
    return { skipped: true, reason: 'locked' };
  }

  const logger = streamToTelegram ? createTelegramLogger(env) : createConsoleLogger();
  let shouldStop = false;

  try {
    const exams = loadExams(env);
    logger.log(`🔍 [${new Date().toISOString()}] Checking ${exams.length} exam(s)...`);

    const results = await checkExams(env, exams, logger);

    for (const result of results) {
      logger.log(`  ${formatExamResult(result)}`);

      if (await shouldNotifyBooking(env, result.examId, result)) {
        const exam = exams.find((entry) => entry.id === result.examId);
        if (exam) {
          await sendBookingAlert(env, exam, result);
          logger.log(`  📨 Booking alert sent for ${result.examId}`);
        }
      }

      await updateExamState(env, result.examId, {
        status: result.status,
        booked: result.booked,
        details: result.details,
      });

      if (result.booked && result.status === 'booked') {
        logger.log('🛑 Exam booked — stopping checker.');
        await stopChecker(env);
        shouldStop = true;
        break;
      }
    }

    return { results, shouldStop };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.log(`❌ Check failed: ${message}`);
    console.error('Check failed:', message);
    if (streamToTelegram) {
      await sendErrorAlert(env, message).catch(() => {});
    }
    throw error;
  } finally {
    await logger.flush();
    await releaseCheckLock(env);
  }
}
