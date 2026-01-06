#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import { fileURLToPath } from 'url';

import { createLogger } from './logger.js';
import { loadControllers } from './controllerLoader.js';
import { resolveFromRepo, loadEnv } from '../lib/common/env.js';
import { writeJson } from './artifacts.js';
import { getEndpointById } from './endpointRegistry.js';
import { runnerLogin } from './login.js';
import { writeTestResult, writeAttachment } from './allureWriter.js';
import { sanitizeForReporting } from '../tests/common/reportSanitizer.js';
import { saveHtmlReport } from './htmlReporter.js';

const __filename = fileURLToPath(import.meta.url);

// Disable controller-level Allure noise when running scripted scenarios.
if (process.env.CATALOG_RUN !== '1') {
  process.env.CATALOG_RUN = '1';
}

function getByPath(source, path, defaultValue = undefined) {
  if (!path) return source;
  return String(path)
    .split('.')
    .reduce((acc, part) => (acc != null && part in Object(acc) ? acc[part] : undefined), source) ?? defaultValue;
}

function matchesCriteria(item, criteria = {}) {
  if (!criteria || typeof criteria !== 'object') return true;
  return Object.entries(criteria).every(([key, expected]) => {
    const actual = getByPath(item, key);
    if (typeof expected === 'function') return !!expected(actual, item);
    if (Array.isArray(expected)) return expected.includes(actual);
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if (Array.isArray(expected.$in)) return expected.$in.includes(actual);
      if ('$ne' in expected) return actual !== expected.$ne;
      if (expected.$contains) return typeof actual === 'string' && String(actual).includes(expected.$contains);
      return actual === expected;
    }
    return actual === expected;
  });
}

function filterBy(items = [], criteria = {}) {
  if (!Array.isArray(items) || !criteria) return Array.isArray(items) ? items : [];
  return items.filter(item => matchesCriteria(item, criteria));
}

function pickRandom(items = []) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const index = Math.floor(Math.random() * items.length);
  return items[index] ?? null;
}

function findBy(items = [], criteria = {}) {
  const [first] = filterBy(items, criteria);
  return first ?? null;
}

const templateHelpers = { filterBy, pickRandom, findBy, getByPath };

function parseArgs(argv) {
  const args = { file: null, user: null, envFile: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file' || a === '-f') args.file = argv[++i];
    else if (a === '--user' || a === '-u') args.user = argv[++i];
    else if (a === '--env' || a === '-e') args.envFile = argv[++i];
  }
  if (!args.file) throw new Error('Укажите --file <сценарий.yaml>');
  return args;
}

function normalizeScenario(obj) {
  if (obj.steps && obj.execution_order) return obj;
  const stepName = obj.name || 'step';
  return {
    scenario: obj.scenario || obj.name || stepName,
    steps: { [stepName]: obj },
    execution_order: [stepName],
  };
}

function substitute(value, ctx) {
  if (typeof value === 'string') {
    return value
      .replace(/{{\s*sessionToken\s*}}/gi, ctx.sessionToken)
      .replace(/\$\{env:([A-Z0-9_]+)\}/gi, (_, k) => process.env[k] ?? '');
  }
  if (Array.isArray(value)) return value.map(v => substitute(v, ctx));
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value)) out[k] = substitute(value[k], ctx);
    return out;
  }
  return value;
}

function getPinCodeFromEnvTxt() {
  const envFile = path.resolve(process.cwd(), 'env.txt');
  if (!fs.existsSync(envFile)) return null;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const [k, v] = line.split('=');
    if (k?.trim() === 'PINCODE') return v?.trim();
  }
  return null;
}

function evaluateTemplate(expr, vars, helpers) {
  try {
    const fn = new Function('vars', 'helpers', `with (helpers) { with (vars) { return (${expr}); } }`);
    return fn(vars, helpers);
  } catch {
    return undefined;
  }
}

function resolveTemplateVars(value, vars, helpers) {
  if (typeof value === 'string') {
    const full = value.match(/^{{\s*([^{}]+?)\s*}}$/);
    if (full) {
      const evaluated = evaluateTemplate(full[1], vars, helpers);
      return evaluated === undefined ? '' : evaluated;
    }
    return value.replace(/{{\s*([^{}]+?)\s*}}/g, (_, expr) => {
      const evaluated = evaluateTemplate(expr, vars, helpers);
      if (evaluated === undefined || evaluated === null) return '';
      return String(evaluated);
    });
  }
  if (Array.isArray(value)) return value.map(v => resolveTemplateVars(v, vars, helpers));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = resolveTemplateVars(v, vars, helpers);
    return out;
  }
  return value;
}

(async () => {
  const args = parseArgs(process.argv);
  if (args.envFile) process.env.AUTO_ENV_FILE = args.envFile;

  const logger = createLogger({});
  const login = await runnerLogin({ forceRefresh: false });
  const sessionToken = login.sessionToken;

  await loadControllers();

  const scenFile = path.isAbsolute(args.file)
    ? args.file
    : path.resolve(process.cwd(), args.file);

  if (!fs.existsSync(scenFile)) {
    throw new Error(`Файл не найден: ${scenFile}`);
  }

  const raw = YAML.parse(fs.readFileSync(scenFile, 'utf8'));
  const scen = normalizeScenario(raw);
  const scenName = scen.scenario || path.basename(scenFile, '.yaml');

  const userArtifactsKey = (args.user || 'user').trim() || 'user';
  const artifactsDir = resolveFromRepo(
    'artifacts',
    'users',
    userArtifactsKey,
    'controllerRuns',
    `${scenName}_${new Date().toISOString().replace(/[:.]/g, '-')}`
  );
  fs.mkdirSync(artifactsDir, { recursive: true });

  const initialVars =
    scen.variables && typeof scen.variables === 'object'
      ? JSON.parse(JSON.stringify(scen.variables))
      : {};
  const ctx = { sessionToken, vars: { ...initialVars } };
  ctx.vars.sessionToken = sessionToken;

  const envVars = loadEnv(undefined, { useCache: true }) || {};
  const envLoginEmail = envVars.LOGIN_EMAIL || envVars.login_email;

  const cliUser = (args.user || '').trim() || null;
  const userScopeForReports =
    cliUser ||
    login.loginResponse?.User?.Email ||
    login.loginResponse?.Email ||
    login.loginResponse?.UserName ||
    envLoginEmail ||
    process.env.AUTO_USER_KEY ||
    'session';

  const runStartedAt = Date.now();
  const htmlReportEntries = [];
  let stepCounter = 0;

  for (const stepName of scen.execution_order) {
    const step = scen.steps[stepName];
    if (!step.use) continue;

    logger.info(`▶ ${stepName}`);
    const orderIndex = ++stepCounter;

    const ep = await getEndpointById(step.use);
    if (!ep) throw new Error(`Endpoint не найден: ${step.use}`);

    let payload = step.request?.body
      ? JSON.parse(JSON.stringify(step.request.body))
      : {};

    payload = substitute(payload, { sessionToken });

    if (!payload.PinCode) payload.PinCode = getPinCodeFromEnvTxt() ?? '';
    if (!payload.Token) payload.Token = sessionToken;

    payload = resolveTemplateVars(payload, ctx.vars, templateHelpers);

    const started = Date.now();
    let result, error;

    try {
      result = await ep.execute(payload);
    } catch (err) {
      error = err;
    }

    const durationMs = Date.now() - started;
    const cleanRes = result?.response ?? result;
    const sanitizedResponse = cleanRes !== undefined ? sanitizeForReporting(cleanRes) : cleanRes;
    const responseForReports = sanitizedResponse ?? { error: error?.message };

    const varName = step.saveAs || stepName;
    ctx.vars[varName] = cleanRes;

    const requestForReports = sanitizeForReporting(payload);
    const executedAtIso = new Date(started).toISOString();
    const stepStatus = error ? 'failed' : 'passed';

    htmlReportEntries.push({
      order: orderIndex,
      title: step.title || stepName,
      endpoint: step.use,
      status: stepStatus,
      startedAtIso: executedAtIso,
      durationMs,
      request: requestForReports,
      response: responseForReports,
      errorMessage: error?.message || null,
    });

    if (step.title) {
      const reqAtt = writeAttachment('Request', requestForReports, 'application/json');
      const respAtt = writeAttachment('Response', responseForReports, 'application/json');

      writeTestResult(
        {
          name: step.title,
          fullName: `${scen.scenario} / ${step.title}`,
          status: stepStatus,
          labels: [
            { name: 'suite', value: scen.scenario },
            { name: 'subSuite', value: ep.meta?.domain || 'Unknown' },
            { name: 'ep', value: step.use },
          ],
          description: `Executed at ${executedAtIso} (UTC)`,
          parameters: [
            { name: 'Order', value: String(orderIndex) },
            { name: 'Executed At (UTC)', value: executedAtIso },
            { name: 'Endpoint', value: step.use },
          ],
          attachments: [reqAtt, respAtt],
        },
        { startedAt: started, durationMs, error }
      );
    }

    writeJson(
      path.join(artifactsDir, `${stepName}_response.json`),
      responseForReports
    );

    logger.info(`✓ ${stepName} (${durationMs} мс)`);
  }

  const runFinishedAt = Date.now();
  try {
    const htmlReportPath = saveHtmlReport({
      scenarioName: scen.scenario || scenName,
      entries: htmlReportEntries,
      startedAt: runStartedAt,
      finishedAt: runFinishedAt,
      userScope: userScopeForReports,
    });
    if (htmlReportPath) {
      logger.info(`[report] HTML сохранен: ${htmlReportPath}`);
    }
  } catch (reportError) {
    logger.warn(`[report] Ошибка сохранения HTML отчета: ${reportError.message}`);
  }

  logger.info('ГОТОВО: ' + artifactsDir);
})().catch(err => {
  console.error('ОШИБКА:', err);
  process.exitCode = 1;
});
