#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import { fileURLToPath } from 'url';

import { createLogger } from './logger.js';
import { loadControllers } from './controllerLoader.js';
import { resolveFromRepo } from '../lib/common/env.js';
import { writeJson } from './artifacts.js';
import { getEndpointById } from './endpointRegistry.js';
import { runnerLogin } from './login.js';
import { writeTestResult, writeAttachment } from './allureWriter.js';
import { sanitizeForReporting } from '../tests/common/reportSanitizer.js';

const __filename = fileURLToPath(import.meta.url);

function parseArgs(argv) {
  const args = { file: null, user: 'user', envFile: null };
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

function resolveTemplateVars(obj, vars) {
  return JSON.parse(
    JSON.stringify(obj).replace(/{{([A-Za-z0-9_.\[\]]+)}}/g, (_, expr) => {
      try {
        const fn = new Function('vars', `with (vars) { return ${expr} }`);
        const val = fn(vars);
        return val ?? '';
      } catch (e) {
        return '';
      }
    })
  );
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

  const artifactsDir = resolveFromRepo(
    'artifacts',
    'users',
    args.user,
    'controllerRuns',
    `${scenName}_${new Date().toISOString().replace(/[:.]/g, '-')}`
  );
  fs.mkdirSync(artifactsDir, { recursive: true });

  const ctx = { sessionToken, vars: {} };

  for (const stepName of scen.execution_order) {
    const step = scen.steps[stepName];
    if (!step.use) continue;

    logger.info(`▶ ${stepName}`);

    const ep = await getEndpointById(step.use);
    if (!ep) throw new Error(`Endpoint не найден: ${step.use}`);

    let payload = step.request?.body
      ? JSON.parse(JSON.stringify(step.request.body))
      : {};

    payload = substitute(payload, { sessionToken });

    if (!payload.PinCode) payload.PinCode = getPinCodeFromEnvTxt() ?? '';
    if (!payload.Token) payload.Token = sessionToken;

    payload = resolveTemplateVars(payload, ctx.vars);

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

    const cleanReq = { endpoint: step.use, body: payload };

    if (step.title) {
      const reqAtt = writeAttachment('Request', cleanReq, 'application/json');
      const respAtt = writeAttachment('Response', responseForReports, 'application/json');

      writeTestResult(
        {
          name: step.title,
          fullName: `${scen.scenario} / ${step.title}`,
          status: error ? 'failed' : 'passed',
          labels: [
            { name: 'suite', value: scen.scenario },
            { name: 'subSuite', value: ep.meta?.domain || 'Unknown' },
            { name: 'ep', value: step.use },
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

  logger.info('ГОТОВО: ' + artifactsDir);
})().catch(err => {
  console.error('ОШИБКА:', err);
  process.exitCode = 1;
});
