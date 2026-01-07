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
import { getSettings } from '../tests/common/settings.js';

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

function ensureValue(value, message = 'Не найдено требуемое значение') {
  if (value === undefined || value === null || value === '') {
    throw new Error(message);
  }
  return value;
}

const templateHelpers = { filterBy, pickRandom, findBy, getByPath, ensure: ensureValue };
const settings = getSettings();
const helperReportingConfigMap =
  settings?.scenario?.helperReporting && typeof settings.scenario.helperReporting === 'object'
    ? settings.scenario.helperReporting
    : {};

function getHelperReportingConfig(domain) {
  const normalizedDomain =
    typeof domain === 'string' && domain.length ? domain : String(domain || '');
  const defaultCfg = helperReportingConfigMap.default || {};
  const domainCfg =
    (typeof normalizedDomain === 'string' && helperReportingConfigMap[normalizedDomain]) ||
    (typeof normalizedDomain === 'string' &&
      helperReportingConfigMap[normalizedDomain.toLowerCase()]) ||
    {};
  return {
    enabled: true,
    useTargetLabels: true,
    ...defaultCfg,
    ...domainCfg,
  };
}

function sanitizeUserScopeValue(value) {
  const raw = String(value || '').trim().toLowerCase();
  const cleaned = raw.replace(/[^a-z0-9._@-]+/g, '_').replace(/_+/g, '_');
  return cleaned || 'session';
}

function sanitizeSegment(value, fallback = 'value') {
  const raw = String(value || '').trim();
  return raw.replace(/[^a-z0-9._-]+/gi, '_') || fallback;
}

function formatDateSegment(date) {
  return date.toISOString().slice(0, 10);
}

function formatTimeSegment(date) {
  return date.toISOString().slice(11, 19).replace(/:/g, '-');
}

function formatDateTimeStamp(date) {
  return `${formatDateSegment(date)}_${formatTimeSegment(date)}`;
}

function fillTemplateString(template, values) {
  if (!template) return '';
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key) => values[key.toLowerCase()] ?? '');
}

function ensureDir(targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
}

function writeResponseFileIfNeeded({ step, cleanResponse, scenarioSafeName, userScope, executedAt, stepName }) {
  const fileCfg = step?.responseFile;
  if (!fileCfg || cleanResponse == null) return null;
  const cfg = typeof fileCfg === 'string' ? { name: fileCfg } : { ...fileCfg };
  if (!cfg.name) return null;

  const executionDate = executedAt ? new Date(executedAt) : new Date();
  const values = {
    date: formatDateSegment(executionDate),
    time: formatTimeSegment(executionDate),
    datetime: formatDateTimeStamp(executionDate),
    scenario: scenarioSafeName,
    step: sanitizeSegment(stepName, stepName),
  };

  const sanitizedUser = sanitizeUserScopeValue(userScope);
  const downloadsBase = resolveFromRepo('reports', sanitizedUser, 'downloads', scenarioSafeName);
  ensureDir(downloadsBase);

  const normalizedName = sanitizeSegment(
    fillTemplateString(cfg.name, values),
    `${values.step}_${values.datetime}`
  );
  const targetPath = path.join(downloadsBase, normalizedName);

  let bufferData = null;
  if (Buffer.isBuffer(cleanResponse)) {
    bufferData = Buffer.from(cleanResponse);
  } else if (cleanResponse instanceof ArrayBuffer) {
    bufferData = Buffer.from(new Uint8Array(cleanResponse));
  } else if (ArrayBuffer.isView(cleanResponse)) {
    bufferData = Buffer.from(
      cleanResponse.buffer,
      cleanResponse.byteOffset || 0,
      cleanResponse.byteLength
    );
  } else if (typeof cleanResponse === 'string') {
    const encoding = cfg.encoding || 'binary';
    const safeEncoding = ['base64', 'binary', 'utf8'].includes(encoding) ? encoding : 'binary';
    bufferData = Buffer.from(cleanResponse, safeEncoding);
  } else if (cleanResponse && typeof cleanResponse === 'object' && cleanResponse.type === 'Buffer' && Array.isArray(cleanResponse.data)) {
    bufferData = Buffer.from(cleanResponse.data);
  } else if (cleanResponse && typeof cleanResponse === 'object') {
    bufferData = Buffer.from(JSON.stringify(cleanResponse, null, 2), 'utf8');
  } else if (Array.isArray(cleanResponse)) {
    bufferData = Buffer.from(JSON.stringify(cleanResponse, null, 2), 'utf8');
  }

  if (!bufferData) return null;
  fs.writeFileSync(targetPath, bufferData);
  return targetPath;
}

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
  const scenarioNameSafe =
    sanitizeSegment(scen.scenario || scenName || 'scenario', 'scenario');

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

  const sanitizedUserScopeValue = sanitizeUserScopeValue(userScopeForReports);

  const runStartedAt = Date.now();
  const htmlReportEntries = [];
  let stepCounter = 0;
  let failureOccurred = false;

  for (const stepName of scen.execution_order) {
    const step = scen.steps[stepName];
    if (!step.use) continue;

    const alwaysRun = step?.alwaysRun === true;
    const orderIndex = ++stepCounter;

    if (failureOccurred && !alwaysRun) {
      logger.warn(`[skip] ${stepName} пропущен из-за предыдущей ошибки`);
      htmlReportEntries.push({
        order: orderIndex,
        title: step.title || stepName,
        endpoint: step.use || stepName,
        status: 'skipped',
        startedAtIso: null,
        durationMs: 0,
        request: null,
        response: null,
        errorMessage: 'Пропущено из-за предыдущей ошибки',
        downloadFile: null,
        skipReason: 'Пропущено из-за предыдущей ошибки',
      });

      if (step.title) {
        writeTestResult(
          {
            name: step.title,
            fullName: `${scen.scenario} / ${step.title}`,
            status: 'skipped',
            labels: [
              { name: 'suite', value: scen.scenario },
              { name: 'subSuite', value: scen.scenario },
              { name: 'ep', value: step.use || stepName },
            ],
            description: 'Шаг пропущен из-за предыдущей ошибки',
            attachments: [],
          },
          { startedAt: Date.now(), durationMs: 0 }
        );
      }

      ctx.vars[step.saveAs || stepName] = null;
      continue;
    }

    logger.info(`▶ ${stepName}`);

    const ep = await getEndpointById(step.use);
    if (!ep) throw new Error(`Endpoint не найден: ${step.use}`);

    let payload = step.request?.body
      ? JSON.parse(JSON.stringify(step.request.body))
      : {};

    payload = substitute(payload, { sessionToken });
    const injectedFields = new Set();
    const hasMeaningfulValue = value =>
      !(value === undefined || value === null || value === '');

    const pinProvided =
      Object.prototype.hasOwnProperty.call(payload, 'PinCode') && hasMeaningfulValue(payload.PinCode);
    if (!pinProvided) {
      const pinFromEnv = getPinCodeFromEnvTxt() ?? '';
      if (pinFromEnv !== '') {
        payload.PinCode = pinFromEnv;
        injectedFields.add('PinCode');
      }
    }
    const tokenProvided =
      Object.prototype.hasOwnProperty.call(payload, 'Token') && hasMeaningfulValue(payload.Token);
    if (!tokenProvided) {
      payload.Token = sessionToken;
      injectedFields.add('Token');
    }

    payload = resolveTemplateVars(payload, ctx.vars, templateHelpers);

    const isScenarioHelperCall = ep.meta?.domain === 'ScenarioHelper';
    const helperCfg = getHelperReportingConfig(ep.meta?.domain);
    const helperEnabled = helperCfg.enabled !== false;
    const helperControllerName =
      isScenarioHelperCall && helperEnabled ? payload?.controller || null : null;
    const helperMethodName =
      isScenarioHelperCall && helperEnabled ? payload?.method || null : null;
    const helperEndpointLabel = helperControllerName
      ? helperMethodName
        ? `${helperControllerName}.${helperMethodName}`
        : helperControllerName
      : null;

    const displayEndpoint = step.use;
    const targetEndpointLabel = helperEndpointLabel;
    const targetControllerLabel = helperControllerName;

    const started = Date.now();
    let result, error;

    let metaApplied = false;
    const canAttachMeta = payload && typeof payload === 'object' && !Array.isArray(payload);
    if (canAttachMeta && step.responseFile) {
      const rfCfg =
        typeof step.responseFile === 'object' && step.responseFile !== null
          ? step.responseFile
          : {};
      const desiredResponseType =
        rfCfg.responseType || (rfCfg.encoding === 'binary' ? 'arraybuffer' : null);
      if (desiredResponseType) {
        const meta = payload.__meta && typeof payload.__meta === 'object' ? payload.__meta : {};
        meta.responseType = meta.responseType || desiredResponseType;
        payload.__meta = meta;
        metaApplied = true;
      }
    }

    try {
      result = await ep.execute(payload);
    } catch (err) {
      error = err;
    } finally {
      if (metaApplied && payload && typeof payload === 'object') {
        delete payload.__meta;
      }
    }

    const durationMs = Date.now() - started;
    const cleanRes = result?.response ?? result;
    const sanitizedResponse = cleanRes !== undefined ? sanitizeForReporting(cleanRes) : cleanRes;
    const responseForReports = sanitizedResponse ?? { error: error?.message };

    const varName = step.saveAs || stepName;
    ctx.vars[varName] = cleanRes;

    const requestForReports = sanitizeForReporting(payload);
    for (const injectedField of injectedFields) {
      if (requestForReports && typeof requestForReports === 'object') {
        delete requestForReports[injectedField];
      }
    }
    const executedAtIso = new Date(started).toISOString();

    if (!error && cleanRes && typeof cleanRes === 'object') {
      const hasMatchFlag =
        Object.prototype.hasOwnProperty.call(cleanRes, 'Matched') ||
        Object.prototype.hasOwnProperty.call(cleanRes, 'matched');
      if (hasMatchFlag) {
        const matchRaw =
          Object.prototype.hasOwnProperty.call(cleanRes, 'Matched')
            ? cleanRes.Matched
            : cleanRes.matched;
        const matchedValue = typeof matchRaw === 'boolean' ? matchRaw : Boolean(matchRaw);
        const expectedMatch = step.expect?.matched;
        const requireMatch = step.requireMatch ?? expectedMatch === undefined;
        if (expectedMatch === true && !matchedValue) {
          error = new Error('Ожидалось, что объект появится в выдаче, но этого не произошло.');
        } else if (expectedMatch === false && matchedValue) {
          error = new Error('Ожидалось отсутствие объекта в выдаче, но он найден.');
        } else if (expectedMatch === undefined && requireMatch && !matchedValue) {
          error = new Error('Целевой объект не найден в списке при постраничном поиске.');
        }
      }
    }

    const downloadFilePath = writeResponseFileIfNeeded({
      step,
      cleanResponse: cleanRes,
      scenarioSafeName: scenarioNameSafe,
      userScope: sanitizedUserScopeValue,
      executedAt: executedAtIso,
      stepName,
    });
    if (downloadFilePath) {
      logger.info(`[download] ${stepName}: ${downloadFilePath}`);
    }

    const stepStatus = error ? 'failed' : 'passed';
    const controllerLabel = targetControllerLabel || ep.meta?.domain || 'Unknown';

    htmlReportEntries.push({
      order: orderIndex,
      title: step.title || stepName,
      endpoint: displayEndpoint,
      targetEndpoint: targetEndpointLabel,
      targetController: targetControllerLabel || null,
      targetPath: ep.meta?.path || null,
      status: stepStatus,
      startedAtIso: executedAtIso,
      durationMs,
      request: requestForReports,
      response: responseForReports,
      errorMessage: error?.message || null,
      downloadFile: downloadFilePath ? downloadFilePath.replace(/\\/g, '/') : null,
      skipReason: null,
    });

    if (step.title) {
      const reqAtt = writeAttachment('Request', requestForReports, 'application/json');
      const respAtt = writeAttachment('Response', responseForReports, 'application/json');

      const allureParameters = [
        { name: 'Порядок', value: String(orderIndex) },
        { name: 'Исполнен (UTC)', value: executedAtIso },
        { name: 'Endpoint', value: displayEndpoint },
      ];
      if (targetEndpointLabel) {
        allureParameters.push({ name: 'Целевой endpoint', value: targetEndpointLabel });
      }
      if (controllerLabel) {
        allureParameters.push({ name: 'Контроллер', value: controllerLabel });
      }
      if (isScenarioHelperCall && payload?.listPath) {
        allureParameters.push({ name: 'Путь списка', value: String(payload.listPath) });
      }
      if (ep.meta?.path) {
        allureParameters.push({ name: 'API path', value: ep.meta.path });
      }

      writeTestResult(
        {
          name: step.title,
          fullName: `${scen.scenario} / ${step.title}`,
          status: stepStatus,
          labels: [
            { name: 'suite', value: scen.scenario },
            { name: 'subSuite', value: scen.scenario },
            { name: 'ep', value: displayEndpoint },
            { name: 'controller', value: controllerLabel },
          ],
          description: `Executed at ${executedAtIso} (UTC)`,
          parameters: allureParameters,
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

    if (error) {
      failureOccurred = true;
    }
  }

  const runFinishedAt = Date.now();
  let htmlReportPath = null;
  try {
    htmlReportPath = saveHtmlReport({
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
  if (htmlReportPath) {
    const normalized = htmlReportPath.replace(/\\/g, '/');
    logger.info(`HTML отчет: file:///${normalized}`);
  } else {
    logger.info('HTML отчет: отключен или не был создан.');
  }
})().catch(err => {
  console.error('ОШИБКА:', err);
  process.exitCode = 1;
});
