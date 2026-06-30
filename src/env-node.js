import 'dotenv/config';
import { createFileStateAdapter } from './state-file-adapter.js';

export function createNodeEnv() {
  return {
    ...process.env,
    STATE: createFileStateAdapter(),
  };
}
