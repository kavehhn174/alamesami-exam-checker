#!/usr/bin/env node

/**
 * Cross-platform Cloudflare deploy helper.
 * Used by deploy.sh and deploy.bat.
 *
 * Phases (default: all):
 *   --prepare        Ensure .env, KV namespace, upload secrets
 *   --register-webhook  Point Telegram at the deployed Worker URL
 */

import { randomBytes } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const WRANGLER_CONFIG = resolve(ROOT, 'wrangler.jsonc');
const ENV_CANDIDATES = [resolve(ROOT, '.env'), resolve(ROOT, '.dev.vars')];
const EXAMPLE_ENV = resolve(ROOT, '.dev.vars.example');

const SECRET_KEYS = [
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
  'ALMAESAMI_USERNAME',
  'ALMAESAMI_PASSWORD',
  'WEBHOOK_SECRET',
];

const OPTIONAL_SECRET_KEYS = ['EXAMS_JSON'];

const args = new Set(process.argv.slice(2));
const runPrepare = args.size === 0 || args.has('--prepare');
const runWebhook = args.size === 0 || args.has('--register-webhook');

function log(step, message) {
  console.log(`\n[deploy] ${step}: ${message}`);
}

function run(command, options = {}) {
  return execSync(command, {
    cwd: ROOT,
    stdio: options.inherit ? 'inherit' : 'pipe',
    encoding: 'utf8',
    env: { ...process.env, ...options.env },
  });
}

function wrangler(command, options = {}) {
  const bin = process.platform === 'win32' ? 'npx.cmd wrangler' : 'npx wrangler';
  return run(`${bin} ${command}`, options);
}

function parseEnvFile(path) {
  const env = {};
  const lines = readFileSync(path, 'utf8').split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;

    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    env[key] = value;
  }

  return env;
}

function writeEnvFile(path, env) {
  const lines = readFileSync(path, 'utf8').split(/\r?\n/);
  const seen = new Set();

  const updated = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) {
      return line;
    }

    const key = trimmed.slice(0, trimmed.indexOf('=')).trim();
    if (!(key in env)) return line;

    seen.add(key);
    return `${key}=${env[key]}`;
  });

  for (const key of Object.keys(env)) {
    if (!seen.has(key)) {
      updated.push(`${key}=${env[key]}`);
    }
  }

  writeFileSync(path, `${updated.join('\n').replace(/\n*$/, '')}\n`);
}

function ensureEnvFile() {
  const existing = ENV_CANDIDATES.find((path) => existsSync(path));
  if (existing) {
    log('env', `Using ${existing}`);
    return existing;
  }

  if (!existsSync(EXAMPLE_ENV)) {
    throw new Error('No .env file found and .dev.vars.example is missing.');
  }

  const target = ENV_CANDIDATES[0];
  writeFileSync(target, readFileSync(EXAMPLE_ENV));
  log('env', `Created ${target} from .dev.vars.example — fill in your values and run again.`);
  throw new Error(`Please edit ${target} with your credentials, then re-run deploy.`);
}

function ensureWebhookSecret(envPath, env) {
  if (env.WEBHOOK_SECRET?.trim()) return env;

  env.WEBHOOK_SECRET = randomBytes(32).toString('hex');
  writeEnvFile(envPath, env);
  log('env', `Generated WEBHOOK_SECRET and saved it to ${envPath}`);
  return env;
}

function readWorkerName() {
  const config = readFileSync(WRANGLER_CONFIG, 'utf8');
  const match = config.match(/"name"\s*:\s*"([^"]+)"/);
  if (!match) throw new Error('Could not read worker name from wrangler.jsonc');
  return match[1];
}

function readKvNamespaceId() {
  const config = readFileSync(WRANGLER_CONFIG, 'utf8');
  const match = config.match(/"kv_namespaces"\s*:\s*\[\s*\{[^}]*"id"\s*:\s*"([^"]+)"/s);
  return match?.[1] ?? '';
}

function writeKvNamespaceId(namespaceId) {
  const config = readFileSync(WRANGLER_CONFIG, 'utf8');
  const updated = config.replace(
    /("kv_namespaces"\s*:\s*\[\s*\{[\s\S]*?"id"\s*:\s*")([^"]+)(")/,
    `$1${namespaceId}$3`,
  );
  writeFileSync(WRANGLER_CONFIG, updated);
}

function kvNamespaceExists(namespaceId) {
  if (!namespaceId || namespaceId.includes('REPLACE')) return false;

  try {
    const output = wrangler('kv namespace list');
    const namespaces = JSON.parse(output);
    return namespaces.some((entry) => entry.id === namespaceId);
  } catch {
    return false;
  }
}

function ensureKvNamespace() {
  const currentId = readKvNamespaceId();
  if (kvNamespaceExists(currentId)) {
    log('kv', `Using existing KV namespace ${currentId}`);
    return currentId;
  }

  log('kv', 'Creating Workers KV namespace STATE...');
  const output = wrangler('kv namespace create STATE');
  const match = output.match(/id\s*=\s*"([^"]+)"/i) ?? output.match(/"id"\s*:\s*"([^"]+)"/);
  if (!match) {
    throw new Error(`Could not parse KV namespace id from wrangler output:\n${output}`);
  }

  const namespaceId = match[1];
  writeKvNamespaceId(namespaceId);
  log('kv', `Updated wrangler.jsonc with namespace id ${namespaceId}`);
  return namespaceId;
}

function uploadSecret(key, value) {
  const bin = process.platform === 'win32' ? 'npx.cmd wrangler' : 'npx wrangler';
  execSync(`${bin} secret put ${key}`, {
    cwd: ROOT,
    input: value,
    stdio: ['pipe', 'inherit', 'inherit'],
    env: process.env,
  });
}

function uploadSecrets(env) {
  for (const key of SECRET_KEYS) {
    const value = env[key]?.trim();
    if (!value) {
      throw new Error(`Missing required value in .env: ${key}`);
    }
    log('secrets', `Uploading ${key}...`);
    uploadSecret(key, value);
  }

  for (const key of OPTIONAL_SECRET_KEYS) {
    const value = env[key]?.trim();
    if (!value) continue;
    log('secrets', `Uploading optional ${key}...`);
    uploadSecret(key, value);
  }
}

function getWorkerUrl() {
  const fromEnv = process.env.DEPLOYED_WORKER_URL?.trim();
  if (fromEnv) {
    return fromEnv.replace(/\/$/, '');
  }

  const workerName = readWorkerName();

  try {
    const output = wrangler(`deployments list --name ${workerName} --json`);
    const deployments = JSON.parse(output);
    const first = deployments?.[0];
    const candidates = [first?.url, first?.environment?.url, first?.script?.url];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.startsWith('https://')) {
        return candidate.replace(/\/$/, '');
      }
    }
  } catch {
    // fall through
  }

  throw new Error(
    'Could not determine Worker URL automatically. Re-run deploy and ensure DEPLOYED_WORKER_URL is set.',
  );
}

async function verifyWorkerHealth(workerUrl) {
  log('health', `Checking ${workerUrl} ...`);
  const response = await fetch(workerUrl);
  const body = await response.text();

  if (!response.ok) {
    throw new Error(
      `Worker is not responding (${response.status}). Deploy may have failed — check deploy output above.`,
    );
  }

  if (!body.includes('AlmaEsami')) {
    throw new Error('Worker responded but did not return the expected health page.');
  }

  log('health', 'Worker is live');
}

async function registerWebhook(env) {
  const workerUrl = getWorkerUrl();
  await verifyWorkerHealth(workerUrl);
  const webhookUrl = `${workerUrl}/webhook`;

  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: env.WEBHOOK_SECRET,
      allowed_updates: ['message'],
      drop_pending_updates: true,
    }),
  });

  const result = await response.json();
  if (!result.ok) {
    throw new Error(`Failed to register Telegram webhook: ${JSON.stringify(result)}`);
  }

  log('webhook', `Registered ${webhookUrl}`);
  console.log(`\n✅ Deployment complete`);
  console.log(`   Worker:  ${workerUrl}`);
  console.log(`   Webhook: ${webhookUrl}`);
  console.log(`   Logs:    npm run tail`);
}

async function main() {
  const envPath = ensureEnvFile();
  let env = parseEnvFile(envPath);
  env = ensureWebhookSecret(envPath, env);

  if (runPrepare) {
    ensureKvNamespace();
    uploadSecrets(env);
  }

  if (runWebhook) {
    await registerWebhook(env);
  }
}

main().catch((error) => {
  console.error(`\n❌ Deploy setup failed: ${error.message}`);
  process.exit(1);
});
