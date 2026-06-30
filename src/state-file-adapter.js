import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const STATE_FILE = resolve('./data/state.json');
const memory = new Map();
const expirations = new Map();

function loadFileStore() {
  try {
    const parsed = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
    if (parsed.values) {
      for (const [key, value] of Object.entries(parsed.values)) {
        memory.set(key, value);
      }
      if (parsed.expirations) {
        for (const [key, expiresAt] of Object.entries(parsed.expirations)) {
          expirations.set(key, expiresAt);
        }
      }
      return;
    }
    for (const [key, value] of Object.entries(parsed)) {
      memory.set(key, value);
    }
  } catch {
    // fresh store
  }
}

function isExpired(key) {
  const expiresAt = expirations.get(key);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    memory.delete(key);
    expirations.delete(key);
    return true;
  }
  return false;
}

function persistFileStore() {
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(
    STATE_FILE,
    JSON.stringify(
      {
        values: Object.fromEntries(memory),
        expirations: Object.fromEntries(expirations),
      },
      null,
      2,
    ),
  );
}

loadFileStore();

/** File-backed state store compatible with the KV-style API used by state.js. */
export function createFileStateAdapter() {
  return {
    async get(key) {
      if (isExpired(key)) return null;
      return memory.get(key) ?? null;
    },
    async put(key, value, options = {}) {
      memory.set(key, value);
      if (options.expirationTtl) {
        expirations.set(key, Date.now() + options.expirationTtl * 1000);
      } else {
        expirations.delete(key);
      }
      persistFileStore();
    },
    async delete(key) {
      memory.delete(key);
      expirations.delete(key);
      persistFileStore();
    },
  };
}
