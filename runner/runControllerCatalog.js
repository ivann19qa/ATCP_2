#!/usr/bin/env node
/*
 *  runControllerCatalog.js  →  запускает сценарии ИСКЛЮЧИТЕЛЬНО через контроллеры
 *  npm run controllers:run:catalog -- --catalog scenarios/catalog1.yaml
 */
import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { createLogger } from './logger.js';
import { loadEnv, resolveFromRepo } from '../lib/common/env.js';
import { cleanupBySettings } from './cleanup.js';
import { authenticate } from '../lib/common/auth.js';

const __filename = fileURLToPath(import.meta.url);
const logger = createLogger({});

/* ---------- парсер CLI ---------- */
function parseArgs(argv) {
  const args = { catalog: 'scenarios/catalog.yaml', envFile: null, user: null, failFast: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--catalog' || a === '-c')          { args.catalog = argv[++i]; continue; }
    if (a === '--env-file' || a === '--env')    { args.envFile = argv[++i]; continue; }
    if (a === '--user')                         { args.user   = argv[++i]; continue; }
    if (a === '--fail-fast')                    { args.failFast = true; continue; }
  }
  return args;
}

/* ---------- читаем каталог ---------- */
function readCatalog(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const items = [];
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const [file, flag] = t.split('|').map(v => v.trim());
    if (!file) continue;
    const use = ['true','1','yes'].includes((flag || '').toLowerCase());
    items.push({ file, name: path.basename(file), use, repeat: 1 });
  }
  return items;
}

/* ---------- ищем сценарий ---------- */
function resolveScenarioPath(input) {
  if (fs.existsSync(input)) return path.resolve(input);
  const scenRoot = path.join(process.cwd(), 'scenarios');
  const stack = [scenRoot];
  while (stack.length) {
    const dir = stack.pop();
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile() && e.name === path.basename(input)) return full;
    }
  }
  return path.resolve(input);
}

/* ---------- запускаем ОДИН сценарий через КОНТРОЛЛЕРЫ ---------- */
function spawnControllerScenario({ file, envFile, user }) {
  return new Promise(res => {
    const args = ['runner/runControllerScenarioOnly.js'];
    if (envFile) args.push('--env', envFile);
    if (user)    args.push('--user', user);
    args.push('--file', file);

    const child = spawn(process.execPath, args, {
      stdio: 'inherit',
      env: { ...process.env, SESSION_TOKEN: process.env.SESSION_TOKEN }
    });
    child.on('exit', c => res(c || 0));
    child.on('error', () => res(1));
  });
}

/* ---------- main ---------- */
async function main() {
  const { catalog, envFile, user, failFast } = parseArgs(process.argv);
  const fullCatalog = path.resolve(catalog);
  if (!fs.existsSync(fullCatalog)) {
    console.error(`[catalog] File not found: ${fullCatalog}`);
    process.exitCode = 2;
    return;
  }

  if (envFile) process.env.AUTO_ENV_FILE = envFile;

  // 🔐 авторизуемся 1 раз и записываем токен в env
  logger.info('[catalog] Authenticating...');
  const session = await authenticate({ forceRefresh: true });
  if (!session?.sessionToken) throw new Error('[catalog] sessionToken not received');
  process.env.SESSION_TOKEN = session.sessionToken;
  logger.info('[catalog] SESSION_TOKEN ready');

  const env        = loadEnv(undefined, { useCache: false });
  const userKeyRaw = (user || env.LOGIN_EMAIL || 'user').trim().toLowerCase();
  const userKey    = userKeyRaw.replace(/[^a-z0-9._-]+/g, '_');
  process.env.AUTO_USER_KEY = (userKey === 'user' || userKey === 'common') ? 'common' : userKey;

  const settings = (() => { try {
    return JSON.parse(fs.readFileSync(resolveFromRepo('settings.json'), 'utf8'));
  } catch { return {}; } })();
  cleanupBySettings(settings, { userKey });

  const items = readCatalog(fullCatalog);
  let total = 0, passed = 0, failed = 0, skipped = 0;

  for (const it of items) {
    if (!it.use) { skipped++; continue; }

    const filePath = resolveScenarioPath(it.file);

    for (let r = 1; r <= it.repeat; r++) {
      total++;
      logger.info(`[catalog] Running: ${it.name}${it.repeat>1?` (repeat ${r})`:''}`);

      const code = await spawnControllerScenario({ file: filePath, envFile, user });

      if (code === 0) passed++;
      else { failed++; if (failFast) break; }
    }
    if (failFast && failed) break;
  }

  logger.info(`[catalog] Done: total=${total} passed=${passed} failed=${failed} skipped=${skipped}`);
  if (failed) process.exitCode = 1;
}

main().catch(e => {
  console.error('[catalog] ERROR:', e.message);
  process.exitCode = 1;
});