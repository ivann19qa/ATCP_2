import path from 'path';
import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { getEndpointById } from './endpointRegistry.js';
import { loadEnv, resolveFromRepo, resolveUserKey } from '../lib/common/env.js';
import { writeJson } from '../lib/common/files.js';
import { writeAttachment, writeTestResult, setAllureUserScope } from './allureWriter.js';
import { cleanupBySettings } from './cleanup.js';
import { getSession } from '../lib/common/auth.js';
import { sanitizeForReporting } from '../tests/common/reportSanitizer.js';

function readSettings() {
  try {
    const p = resolveFromRepo('settings.json');
    const raw = fs.readFileSync(p, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function parseArgs() {
  const args = process.argv.slice(2);
  let name = null;
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--name' || a === '--id') {
      name = args[++i];
    } else if (a.startsWith('--')) {
      const k = a.replace(/^--/, '');
      opts[k] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
    }
  }
  if (!name && args.length > 0) name = args[0];
  return { name, opts };
}

export async function runEndpoint(name, opts = {}) {
  if (!name) {
    console.error('Endpoint ID not specified');
    process.exit(2);
  }

  if (opts['env-file'] || opts.env) {
    process.env.AUTO_ENV_FILE = String(opts['env-file'] || opts.env);
  }

  if (opts.user) process.env.AUTO_USER_TYPE = String(opts.user).trim();
  const env = loadEnv(undefined, { useCache: false, userType: opts.user || undefined });
  const userKey = resolveUserKey(env, { userType: opts.user || undefined });
  process.env.AUTO_USER_KEY = userKey;
  // Для Allure используем email из env, чтобы метка совпадала с USER_*.
  const reportScope = env.LOGIN_EMAIL || env.login_email || userKey;
  setAllureUserScope(reportScope);

  const settings = readSettings();
  if (process.env.CATALOG_RUN !== '1') {
    cleanupBySettings(settings, { userKey });
  }

  const ep = await getEndpointById(name);
  if (!ep) {
    console.error(`Endpoint not found with ID: ${name}`);
    process.exit(2);
  }

  const testName = ep.name;
  try {
    const started = Date.now();

    // Получаем токен
    const token = await getSession({ forceLogin: false });

    // Подготовка аргумента для execute
    let execArg = {};
    if (ep.meta?.method?.toUpperCase() === 'POST') {
      execArg.body = { Token: token };
    }

    const result = await ep.execute(execArg);

    const artifactsDir = resolveFromRepo('artifacts', 'users', userKey, ep.domain || 'endpoint');
    fs.mkdirSync(artifactsDir, { recursive: true });
    const artifactFile = path.join(artifactsDir, `${ep.id}.response.json`);
    const responseForStorage = result && typeof result === 'object'
      ? { ...result, response: sanitizeForReporting(result?.response ?? result) }
      : sanitizeForReporting(result);
    writeJson(artifactFile, responseForStorage);

    const reqAtt = writeAttachment('Request', result.request, 'application/json');
    const respAtt = writeAttachment('Response', result, 'application/json');
    const labels = [
      { name: 'suite', value: 'Endpoints' },
      { name: 'subSuite', value: ep.meta?.domain || (ep.meta?.name?.split('/')?.[0] || '') },
      { name: 'ep', value: ep.meta?.name || ep.id },
    ];
    writeTestResult(
      { name: testName, attachments: [reqAtt, respAtt], labels },
      { startedAt: started, durationMs: Math.max(1, Date.now() - started) }
    );

    return { ...result, id: ep.id, name: testName, meta: ep.meta, duration: Math.max(1, Date.now() - started) };

  } catch (error) {
    const labels = [
      { name: 'suite', value: 'Endpoints' },
      { name: 'subSuite', value: ep?.meta?.domain || (ep?.meta?.name?.split('/')?.[0] || '') },
      { name: 'ep', value: ep?.meta?.name || name },
    ];

    let respInfo = {};
    if (error?.response) {
      respInfo = { status: error.response.status, data: error.response.data };
    } else if (error?.message) {
      respInfo = { error: error.message };
    }

    const sanitizedErrorInfo = sanitizeForReporting(respInfo);
    try {
      const artifactsDir = resolveFromRepo('artifacts', 'users', userKey, ep?.domain || 'endpoint');
      fs.mkdirSync(artifactsDir, { recursive: true });
      const artifactFile = path.join(artifactsDir, `${ep?.id || name}.response.json`);
      writeJson(artifactFile, { request: { endpoint: ep?.meta?.name || name }, error: sanitizedErrorInfo });
    } catch {}

    writeTestResult({ name: testName, labels, attachments: [writeAttachment('Error', sanitizedErrorInfo, 'application/json')] }, { error, startedAt: Date.now(), durationMs: 1 });
    console.error(`Error executing ${testName}: ${error?.message || ''}`);
    process.exitCode = 1;
    return null;
  }
}

const __filename = fileURLToPath(import.meta.url);
if (import.meta.url === pathToFileURL(__filename).href) {
  const { name, opts } = parseArgs();
  runEndpoint(name, opts);
}
