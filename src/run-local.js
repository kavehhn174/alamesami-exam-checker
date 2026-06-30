import { createNodeEnv } from './env-node.js';
import { runCheck } from './check-runner.js';
import { checkExams } from './checker-playwright.js';
import { browserModeLabel, getBrowserMode } from './browser/mode.js';

async function main() {
  const env = createNodeEnv();
  const mode = getBrowserMode(env);

  console.log('🚀 AlmaEsami checker (local Node.js)');
  console.log(`⚙️ Browser: ${browserModeLabel(mode)} | dryRun: ${env.DRY_RUN === 'true'}`);

  const result = await runCheck(env, {
    streamToTelegram: false,
    checkExams,
    requireWebhook: false,
  });

  if (result.skipped) {
    console.log(`⏭️ Check skipped: ${result.reason}`);
    process.exit(0);
  }

  console.log('✅ Done.');
  if (result.shouldStop) {
    process.exit(0);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
