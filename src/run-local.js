import { createNodeEnv } from './env-node.js';
import { runCheck } from './check-runner.js';

async function main() {
  const env = createNodeEnv();

  console.log('🚀 AlmaEsami checker (local one-shot)');
  console.log(`⚙️ dryRun: ${env.DRY_RUN === 'true'}`);

  const result = await runCheck(env, {
    streamToTelegram: false,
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
