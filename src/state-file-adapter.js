import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const STATE_FILE = resolve('./data/state.json');
const memory = new Map();

function loadFileStore() {
  try {
    const parsed = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
    for (const [key, value] of Object.entries(parsed)) {
      memory.set(key, value);
    }
  } catch {
    // fresh store
  }
}

function persistFileStore() {
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(Object.fromEntries(memory), null, 2));
}

loadFileStore();

/** KV-compatible adapter backed by data/state.json for local Node runs. */
export function createFileStateAdapter() {
  return {
    async get(key) {
      return memory.get(key) ?? null;
    },
    async put(key, value) {
      memory.set(key, value);
      persistFileStore();
    },
    async delete(key) {
      memory.delete(key);
      persistFileStore();
    },
  };
}
