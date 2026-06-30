import { getBrowserMode } from './browser/mode.js';
import { checkExams as checkExamsCloudflare } from './checker-cloudflare.js';

/**
 * Worker-safe entry: always uses Cloudflare Browser Rendering.
 * Playwright is only loaded from src/run-local.js (Node.js).
 */
export async function checkExams(env, exams, logger) {
  const mode = getBrowserMode(env);
  if (mode !== 'cloudflare') {
    throw new Error(
      `BROWSER_MODE=${mode} is not supported in the Worker runtime. ` +
        'Use `npm run check-local` for Playwright, or set BROWSER_MODE=cloudflare.',
    );
  }
  return checkExamsCloudflare(env, exams, logger);
}
