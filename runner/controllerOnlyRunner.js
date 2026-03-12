#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import { fileURLToPath } from 'url';
import { createLogger } from './logger.js';
import { loadControllers } from './controllerLoader.js';
import { resolveFromRepo, loadEnv, resolveUserKey } from '../lib/common/env.js';
import { writeJson } from './artifacts.js';
import { getEndpointById } from './endpointRegistry.js';
import { authenticate } from '../lib/common/auth.js';

const __filename = fileURLToPath(import.meta.url);
const ensureArray = x => (Array.isArray(x) ? x : (x ? [x] : []));
const pretty = o => JSON.stringify(o, null, 2);

function parseArgs(argv) {
  const args = { file: null, user: null, envFile: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file' || a === '-f') { args.file = argv[++i]; continue; }
    if (a === '--user' || a === '-u') { args.user = argv[++i]; continue; }
    if (a === '--env'  || a === '-e') { args.envFile = argv[++i]; continue; }
  }
  if (!args.file) throw new Error('Укажите --file <сценарий.yaml>');
  return args;
}

function normalizeScenario(obj) {
  if (obj.steps && obj.execution_order) return obj;
  const stepName = obj.name || 'step';
  return {
    scenario: obj.scenario || obj.name || stepName,
    steps: { [stepName]: { request: obj.request, dependencies: ensureArray(obj.dependencies) } },
    execution_order: [stepName]
  };
}

(async () => {
  const args = parseArgs(process.argv);
  if (args.envFile) process.env.AUTO_ENV_FILE = args.envFile;
  const scenFile = path.isAbsolute(args.file) ? args.file : path.resolve(process.cwd(), args.file);
  if (!fs.existsSync(scenFile)) throw new Error(`???????? ???? ????????????: ${scenFile}`);

  const raw = YAML.parse(fs.readFileSync(scenFile, 'utf8'));
  const scen = normalizeScenario(raw);
  const scenName = scen.scenario || path.basename(scenFile, '.yaml');
  const scenarioUserType = raw?.UserType ?? raw?.userType ?? raw?.user_type ?? null;
  // UserType ? ???????? ????? ????????? ??? --user.
  const effectiveUserType =
    scenarioUserType && String(scenarioUserType).trim()
      ? String(scenarioUserType).trim()
      : args.user
      ? String(args.user).trim()
      : null;
  if (effectiveUserType) process.env.AUTO_USER_TYPE = effectiveUserType;
  const env = loadEnv(undefined, { useCache: false, userType: effectiveUserType || undefined });
  const userKey = resolveUserKey(env, { userType: effectiveUserType }) || 'common';
  process.env.AUTO_USER_KEY = userKey;

  // Получаем sessionToken один раз
  const preAuth = await authenticate({ forceRefresh: false });
  const sessionToken = preAuth?.sessionToken ?? preAuth?.authToken;
  if (!sessionToken) throw new Error('Не удалось получить sessionToken');

  const logger = createLogger({});
  logger.info(`Запускаем only-controller runner: ${args.file}`);

  await loadControllers();

  const artifactsDir = resolveFromRepo(
    'artifacts',
    'users',
    userKey,
    'controllerRuns',
    `${scenName}_${new Date().toISOString().replace(/[:.]/g, '-')}`
  );
  fs.mkdirSync(artifactsDir, { recursive: true });

  for (const stepName of scen.execution_order) {
    const step = scen.steps[stepName];
    if ((step.type || '').toLowerCase() !== 'endpoint' && !step.use) {
      logger.warn(`Пропуск шага "${stepName}" – не endpoint`);
      continue;
    }

    logger.info(`[run] ${stepName}`);
    const started = Date.now();

    const ep = await getEndpointById(step.use);
    if (!ep) throw new Error(`Endpoint не найден: ${step.use}`);

    // ---- Вставляем payload ----
    let payload = step.request?.body || {};

    // Всегда подставляем sessionToken
    payload.Token = sessionToken;

    // Подставляем env переменные
    Object.keys(payload).forEach(k => {
      if (typeof payload[k] === 'string') {
        payload[k] = payload[k].replace(/\$\{env:([A-Z0-9_]+)\}/gi, (_, name) => env[name] ?? '');
      }
    });

    // Для безопасного теста: если поле AddressBlockchainPairs не заполнено, ставим пустой массив
    if (payload.AddressBlockchainPairs === '${steps.getAddresses.response.Addresses}' || !payload.AddressBlockchainPairs) {
      payload.AddressBlockchainPairs = [];
    }

    const result = await ep.execute(payload);

    const durationMs = Date.now() - started;

    const clean = result?.response ?? result;
    delete clean?.request;

    const out = path.join(artifactsDir, `${stepName}_response.json`);
    writeJson(out, clean);

    logger.info(`[done] ${stepName} -> ${out} (${durationMs} мс)`);
  }

  logger.info('Готово. Артефакты: ' + artifactsDir);
})().catch(e => {
  console.error('Ошибка:', e.message);
  process.exitCode = 1;
});
