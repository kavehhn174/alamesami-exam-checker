import 'dotenv/config';
import { createFileStateAdapter } from './state-file-adapter.js';

export function createNodeEnv() {
  return {
    ...process.env,
    BROWSER_MODE: process.env.BROWSER_MODE ?? 'playwright',
    STATE: createFileStateAdapter(),
  };
}
