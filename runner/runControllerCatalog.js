#!/usr/bin/env node
/*
 *  runControllerCatalog.js  ->  запускает сценарии ИСКЛЮЧИТЕЛЬНО через контроллеры
 *  npm run controllers:run:catalog -- --catalog scenarios/catalog1.yaml
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import YAML from 'yaml';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import axios from 'axios';
import { createLogger } from './logger.js';
import { loadEnv, resolveFromRepo, resolveUserKey } from '../lib/common/env.js';
import { cleanupBySettings } from './cleanup.js';
import { saveScenarioStatisticsReport } from './htmlReporter.js';

const __filename = fileURLToPath(import.meta.url);
const logger = createLogger({});

/* ---------- парсер CLI ---------- */
function parseArgs(argv) {
  const args = {
    catalog: process.env.npm_config_catalog || 'scenarios/catalog.yaml',
    envFile: process.env.npm_config_env_file || process.env.npm_config_env || null,
    user: process.env.npm_config_user || null,
    failFast: String(process.env.npm_config_fail_fast || '').toLowerCase() === 'true',
  };
  const positional = [];
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--catalog' || a === '-c')          { args.catalog = argv[++i]; continue; }
    if (a === '--env-file' || a === '--env')      { args.envFile = argv[++i]; continue; }
    if (a === '--user')                            { args.user   = argv[++i]; continue; }
    if (a === '--fail-fast')                       { args.failFast = true; continue; }
    positional.push(a);
  }

  // npm on Windows may drop unknown named args and pass only positional values to node.
  if (positional.length > 0) {
    const [catalogCandidate, envCandidate] = positional;
    if (catalogCandidate && /\.ya?ml$/i.test(catalogCandidate)) {
      args.catalog = catalogCandidate;
    }
    if (envCandidate && !args.envFile) {
      args.envFile = envCandidate;
    }
  }
  return args;
}

function parseRepeat(value) {
  if (!value) return 1;
  const normalized = String(value).trim().toLowerCase();
  const raw = normalized.startsWith('repeat=') ? normalized.slice('repeat='.length) : normalized;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 1;
}

function isCatalogPath(filePath) {
  if (!filePath) return false;
  const normalized = String(filePath).replace(/\\/g, '/').toLowerCase();
  return normalized === 'catalog.yaml' || normalized.endsWith('/catalog.yaml');
}

function looksLikeCatalogFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return false;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const [fileRaw, flag] = t.split('|').map(v => v.trim());
      if (!fileRaw) continue;
      const flagNormalized = (flag || '').toLowerCase();
      const isFlag = ['true', 'false', '1', '0', 'yes', 'no'].includes(flagNormalized);
      if (!isFlag) continue;
      // Каталог-список: ожидаем строки вида "file.yaml | true".
      if (/\.ya?ml$/i.test(fileRaw)) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function resolveCatalogEntryPath(entryPath, catalogDir) {
  if (!entryPath) return entryPath;
  if (path.isAbsolute(entryPath)) return entryPath;
  const normalized = String(entryPath).replace(/\\/g, '/');
  // Keep repo-relative entries stable (for existing catalogs).
  if (normalized.startsWith('scenarios/')) {
    return path.resolve(process.cwd(), normalized);
  }
  // Otherwise resolve relative to the current catalog file.
  return path.resolve(catalogDir, normalized);
}

/* ---------- читаем каталог ---------- */
function readCatalog(filePath, visited = new Set()) {
  const fullPath = path.resolve(filePath);
  // Prevent cycles when catalogs include other catalogs.
  if (visited.has(fullPath)) return [];
  visited.add(fullPath);

  const raw = fs.readFileSync(fullPath, 'utf8');
  const catalogDir = path.dirname(fullPath);
  const items = [];
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const [fileRaw, flag, repeatRaw] = t.split('|').map(v => v.trim());
    if (!fileRaw) continue;
    const use = ['true', '1', 'yes'].includes((flag || '').toLowerCase());
    const repeat = parseRepeat(repeatRaw);
    const resolved = resolveCatalogEntryPath(fileRaw, catalogDir);

    const resolvedForCheck = fs.existsSync(resolved) ? resolved : resolveScenarioPath(fileRaw);
    const isNestedCatalog = isCatalogPath(resolved) || isCatalogPath(fileRaw) || looksLikeCatalogFile(resolvedForCheck);
    if (isNestedCatalog) {
      if (!use) continue;
      items.push(...readCatalog(resolvedForCheck, visited));
      continue;
    }

    items.push({ file: resolved, name: path.basename(resolved), use, repeat });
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

function sanitizeStatsFileName(value) {
  const raw = String(value || '').trim();
  return raw.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/_+/g, '_') || 'scenario';
}

function readScenarioStatsFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function normalizeUserType(value) {
  const raw = String(value ?? '').trim();
  return raw ? raw.toLowerCase() : null;
}

const scenarioMetaCache = new Map();
function getScenarioMeta(filePath) {
  if (scenarioMetaCache.has(filePath)) return scenarioMetaCache.get(filePath);
  let title = null;
  let userType = null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = YAML.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const candidate = parsed.scenario || parsed.name;
      if (typeof candidate === 'string' && candidate.trim()) title = candidate.trim();
      const userCandidate = parsed.UserType ?? parsed.userType ?? parsed.user_type ?? null;
      if (userCandidate !== null && userCandidate !== undefined && String(userCandidate).trim()) {
        userType = String(userCandidate).trim();
      }
    }
  } catch {
    title = null;
  }
  const fallback = path.basename(filePath, path.extname(filePath));
  const meta = { title: title || fallback, userType: normalizeUserType(userType) };
  // Кешируем метаданные сценария, чтобы не читать файл повторно.
  scenarioMetaCache.set(filePath, meta);
  return meta;
}

function resolveEffectiveUserType(scenarioUserType, cliUser) {
  return normalizeUserType(scenarioUserType) || normalizeUserType(cliUser) || null;
}

function resolveUserKeyForType(userType) {
  const env = loadEnv(undefined, { useCache: true, userType: userType || undefined });
  return resolveUserKey(env, { userType }) || 'common';
}

function sanitizeReportScope(value) {
  const raw = String(value || '').trim().toLowerCase();
  const cleaned = raw.replace(/[^a-z0-9._@-]+/g, '_').replace(/_+/g, '_');
  return cleaned || 'common';
}

function resolveReportScopeForType(userType) {
  // ??? ??????? ?????????? email ?? env, ????? ????? ????????? ? USER_*.
  const env = loadEnv(undefined, { useCache: true, userType: userType || undefined });
  const email = env.LOGIN_EMAIL || env.login_email;
  const fallbackKey = resolveUserKey(env, { userType });
  return sanitizeReportScope(email || fallbackKey || 'common');
}

function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(resolveFromRepo('settings.json'), 'utf8'));
  } catch {
    return {};
  }
}

const DEFAULT_TELEGRAM_CHAT_ID = '-1002763178196';

function resolveTelegramConfig(settings) {
  const cfg = settings?.catalog?.telegram || settings?.telegram || {};
  let env = {};
  try {
    env = loadEnv(undefined, { useCache: true });
  } catch {
    env = {};
  }

  const enabledRaw =
    process.env.TELEGRAM_NOTIFY ??
    process.env.TELEGRAM_ENABLED ??
    env.TELEGRAM_NOTIFY ??
    env.TELEGRAM_ENABLED ??
    cfg.enabled ??
    cfg.enable;
  if (enabledRaw !== undefined) {
    const normalized = String(enabledRaw).trim().toLowerCase();
    if (['0', 'false', 'no', 'off'].includes(normalized)) {
      return { enabled: false, reason: 'disabled' };
    }
  }

  const token =
    process.env.TELEGRAM_BOT_TOKEN ||
    process.env.TELEGRAM_TOKEN ||
    env.TELEGRAM_BOT_TOKEN ||
    env.TELEGRAM_TOKEN ||
    cfg.botToken ||
    cfg.token ||
    null;

  const chatId =
    process.env.TELEGRAM_CHAT_ID ||
    env.TELEGRAM_CHAT_ID ||
    cfg.chatId ||
    cfg.chatID ||
    cfg.chat_id ||
    DEFAULT_TELEGRAM_CHAT_ID;

  if (!token) {
    return { enabled: false, reason: 'missing_token', chatId };
  }

  return { enabled: true, token, chatId };
}

function formatDurationMs(durationMs) {
  const totalSeconds = Math.max(0, Math.floor(Number(durationMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (v) => String(v).padStart(2, '0');
  if (hours > 0) return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

function buildTelegramMessage({
  catalogRelPath,
  total,
  passed,
  failed,
  skipped,
  plannedTotal,
  notRun,
  skippedByCatalog,
  durationMs
}) {
  const status = failed > 0 ? 'FAILED' : 'PASSED';
  const lines = [
    `Catalog run ${status}`,
    `Catalog: ${catalogRelPath}`,
    `Executed: ${total} | Passed: ${passed} | Failed: ${failed} | Skipped: ${skipped}`,
  ];
  if (Number.isFinite(plannedTotal) && plannedTotal !== total) {
    lines.push(`Planned: ${plannedTotal}`);
  }
  if (Number.isFinite(notRun) && notRun > 0) {
    lines.push(`Not run: ${notRun}`);
  }
  if (Number.isFinite(skippedByCatalog) && skippedByCatalog > 0) {
    lines.push(`Catalog skipped: ${skippedByCatalog}`);
  }
  lines.push(`Duration: ${formatDurationMs(durationMs)}`);
  lines.push(`Finished: ${new Date().toISOString()}`);
  return lines.join('\n');
}

async function sendTelegramMessage({ token, chatId, text }) {
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const response = await axios.post(
    url,
    { chat_id: chatId, text },
    { timeout: 15000 }
  );
  const ok = response?.data?.ok;
  if (!ok) {
    const description = response?.data?.description || `HTTP ${response?.status}`;
    throw new Error(description);
  }
}

async function notifyTelegramCatalogComplete({
  settings,
  catalogRelPath,
  total,
  plannedTotal,
  notRun,
  skippedByCatalog,
  passed,
  failed,
  skipped,
  durationMs
}) {
  const cfg = resolveTelegramConfig(settings);
  if (!cfg.enabled) {
    const reason = cfg.reason || 'disabled';
    logger.info(`[catalog] Telegram notify skipped (${reason}).`);
    return;
  }

  const message = buildTelegramMessage({
    catalogRelPath,
    total,
    plannedTotal,
    notRun,
    skippedByCatalog,
    passed,
    failed,
    skipped,
    durationMs,
  });
  try {
    await sendTelegramMessage({ token: cfg.token, chatId: cfg.chatId, text: message });
    logger.info(`[catalog] Telegram notify sent: ${cfg.chatId}`);
  } catch (err) {
    logger.warn(`[catalog] Telegram notify failed: ${err?.message || err}`);
  }
}

function resolveMaxWorkers(settings) {
  const raw = Number(settings?.catalog?.parallel?.maxWorkers ?? settings?.catalog?.maxWorkers);
  if (Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  const cpuCount = os.cpus()?.length || 2;
  return Math.max(1, cpuCount - 1);
}

/* ---------- запуск одного сценария ---------- */
function spawnControllerScenario({ file, envFile, user, statsPath }) {
  return new Promise(res => {
    const args = ['runner/runControllerScenarioOnly.js'];
    if (envFile) args.push('--env', envFile);
    if (user)    args.push('--user', user);
    if (statsPath) args.push('--stats', statsPath);
    args.push('--file', file);

    const child = spawn(process.execPath, args, {
      stdio: 'inherit',
      env: { ...process.env }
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

  const settings = readSettings();
  const catalogCfg = settings?.catalog || {};
  const runMode = String(catalogCfg.runMode || catalogCfg.mode || 'sequential').toLowerCase();
  const runParallel = runMode === 'parallel' || runMode === 'concurrent';
  const maxWorkers = runParallel ? resolveMaxWorkers(settings) : 1;

  // Маркируем дочерние прогоны как catalog, чтобы Allure не чистился между сценариями.
  process.env.CATALOG_RUN = '1';

  const items = readCatalog(fullCatalog);
  const tasks = [];
  const statsSessionStamp = new Date().toISOString().replace(/[:.]/g, '-');
  const statsSessionDirs = new Map();
  const catalogRelPath = path.relative(process.cwd(), fullCatalog).replace(/\\/g, '/');

  const getStatsSessionDir = (reportScope) => {
    if (statsSessionDirs.has(reportScope)) return statsSessionDirs.get(reportScope);
    const dir = resolveFromRepo('reports', reportScope, 'statistics_runs', statsSessionStamp);
    fs.mkdirSync(dir, { recursive: true });
    statsSessionDirs.set(reportScope, dir);
    return dir;
  };

  let skippedByCatalog = 0;
  let runOrder = 0;

  for (const it of items) {
    if (!it.use) { skippedByCatalog += it.repeat; continue; }

    const filePath = resolveScenarioPath(it.file);
    const fileRelPath = path.relative(process.cwd(), filePath).replace(/\\/g, '/');
    const { title: scenarioTitle, userType: scenarioUserType } = getScenarioMeta(filePath);
    const effectiveUserType = resolveEffectiveUserType(scenarioUserType, user);
    const userKey = resolveUserKeyForType(effectiveUserType);
    const reportScope = resolveReportScopeForType(effectiveUserType);

    for (let r = 1; r <= it.repeat; r++) {
      runOrder += 1;
      const runLabel = it.repeat > 1 ? `${scenarioTitle} (repeat ${r}/${it.repeat})` : scenarioTitle;
      const statsFileName = `${String(runOrder).padStart(3, '0')}_${sanitizeStatsFileName(scenarioTitle)}.json`;
      const statsFilePath = path.join(getStatsSessionDir(reportScope), statsFileName);
      tasks.push({
        order: runOrder,
        filePath,
        fileRelPath,
        scenarioTitle,
        runLabel,
        statsFilePath,
        userKey,
        reportScope,
        effectiveUserType,
      });
    }
  }

  if (!tasks.length) {
    logger.info('[catalog] No scenarios to run.');
    return;
  }

  const cleanupScope = String(settings?.cleanup?.scope || 'user').toLowerCase();
  if (cleanupScope === 'all') {
    cleanupBySettings(settings, {});
  } else {
    const uniqueUsers = new Set(tasks.map(task => task.userKey));
    for (const userKey of uniqueUsers) {
      cleanupBySettings(settings, { userKey });
    }
  }

  let passed = 0;
  let failed = 0;
  let skipped = 0;
  let total = 0;
  const sessionStartedAt = Date.now();
  const sessionRuns = [];

  const recordRun = (userKey, runInfo) => {
    sessionRuns.push({ ...runInfo, userKey });
  };

  const handleTaskResult = (taskResult) => {
    const { code, statsFilePath, fileRelPath, runLabel, runStartedAt, runFinishedAt, userKey } = taskResult;
    const statsPayload = readScenarioStatsFile(statsFilePath);
    const runStartedAtResolved = Number(statsPayload?.startedAt) || runStartedAt;
    const runFinishedAtResolved = Number(statsPayload?.finishedAt) || runFinishedAt;
    const durationMsResolved =
      Number.isFinite(statsPayload?.durationMs) && statsPayload?.durationMs > 0
        ? Number(statsPayload.durationMs)
        : runFinishedAtResolved - runStartedAtResolved;
    const statusResolved = statsPayload?.status || (code === 0 ? 'passed' : 'failed');
    const nameResolved = statsPayload?.name || runLabel;
    const fileResolved = statsPayload?.file || fileRelPath;
    // Подхватываем путь к детальному HTML-отчёту из stats файла, если он есть.
    const htmlReportPathResolved = statsPayload?.htmlReportPath || null;

    total += 1;
    const normalizedStatus = String(statusResolved || '').toLowerCase();
    if (normalizedStatus === 'passed') {
      passed += 1;
    } else if (normalizedStatus === 'skipped') {
      skipped += 1;
    } else if (normalizedStatus === 'failed' || normalizedStatus === 'broken') {
      failed += 1;
    } else if (code === 0) {
      passed += 1;
    } else {
      failed += 1;
    }

    // Сохраняем информацию о запуске для сводной статистики.
    recordRun(userKey, {
      order: taskResult.order,
      name: nameResolved,
      file: fileResolved,
      startedAt: runStartedAtResolved,
      finishedAt: runFinishedAtResolved,
      durationMs: durationMsResolved,
      status: statusResolved,
      exitCode: Number.isFinite(statsPayload?.exitCode) ? statsPayload.exitCode : code,
      htmlReportPath: htmlReportPathResolved,
    });
  };

  const runTask = async (task) => {
    logger.info(`[catalog] Running: ${task.runLabel} (user: ${task.userKey})`);
    const runStartedAt = Date.now();
    const code = await spawnControllerScenario({
      file: task.filePath,
      envFile,
      user: task.effectiveUserType || undefined,
      statsPath: task.statsFilePath,
    });
    const runFinishedAt = Date.now();
    return { ...task, code, runStartedAt, runFinishedAt };
  };

  if (!runParallel) {
    for (const task of tasks) {
      const result = await runTask(task);
      handleTaskResult(result);
      if (failFast && result.code !== 0) break;
    }
  } else {
    let index = 0;
    let active = 0;
    let stopScheduling = false;

    await new Promise(resolve => {
      const launchNext = () => {
        if ((stopScheduling || index >= tasks.length) && active === 0) {
          resolve();
          return;
        }
        while (!stopScheduling && active < maxWorkers && index < tasks.length) {
          const task = tasks[index++];
          active += 1;
          runTask(task)
            .then(result => {
              handleTaskResult(result);
              if (failFast && result.code !== 0) stopScheduling = true;
            })
            .catch(() => {
              handleTaskResult({
                ...task,
                code: 1,
                runStartedAt: Date.now(),
                runFinishedAt: Date.now(),
              });
              if (failFast) stopScheduling = true;
            })
            .finally(() => {
              active -= 1;
              launchNext();
            });
        }
      };
      launchNext();
    });
  }

  const sessionFinishedAt = Date.now();

  const runsSorted = sessionRuns.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const startedAt = runsSorted.length
    ? Math.min(...runsSorted.map(r => Number(r.startedAt) || sessionStartedAt))
    : sessionStartedAt;
  const finishedAt = runsSorted.length
    ? Math.max(...runsSorted.map(r => Number(r.finishedAt) || sessionFinishedAt))
    : sessionFinishedAt;
  const statsReportPath = saveScenarioStatisticsReport({
    sessionName: path.basename(fullCatalog),
    runs: runsSorted,
    startedAt: Number.isFinite(startedAt) ? startedAt : sessionStartedAt,
    finishedAt: Number.isFinite(finishedAt) ? finishedAt : sessionFinishedAt,
    userScope: 'all',
    sourceLabel: catalogRelPath,
    globalScope: true,
  });

  const plannedTotal = tasks.length;
  const notRun = Math.max(0, plannedTotal - total);
  logger.info('[catalog] Done: executed=' + total + ' passed=' + passed + ' failed=' + failed + ' skipped=' + skipped +
    ' notRun=' + notRun + ' catalogSkipped=' + skippedByCatalog);
  if (statsReportPath) {
    logger.info('[catalog] Scenario statistics: ' + statsReportPath);
  } else {
    logger.info('[catalog] Scenario statistics: disabled or not generated.');
  }
  await notifyTelegramCatalogComplete({
    settings,
    catalogRelPath,
    total,
    plannedTotal,
    notRun,
    skippedByCatalog,
    passed,
    failed,
    skipped,
    durationMs: finishedAt - startedAt,
  });
  if (failed) process.exitCode = 1;
}

main().catch(e => {
  console.error('[catalog] ERROR:', e.message);
  process.exitCode = 1;
});
