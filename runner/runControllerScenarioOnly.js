#!/usr/bin/env node

import fs from 'fs';

import path from 'path';

import YAML from 'yaml';

import { fileURLToPath } from 'url';



import { createLogger } from './logger.js';

import { loadControllers } from './controllerLoader.js';

import { resolveFromRepo, loadEnv, resolveUserKey } from '../lib/common/env.js';
import { getRequestFieldContract } from '../lib/common/swaggerContract.js';

import { writeJson } from './artifacts.js';

import { getEndpointById } from './endpointRegistry.js';

import { runnerLogin } from './login.js';

import { writeTestResult, writeAttachment, setAllureUserScope } from './allureWriter.js';

import { sanitizeForReporting } from '../tests/common/reportSanitizer.js';

import { saveHtmlReport, saveScenarioStatisticsReport } from './htmlReporter.js';
import { formatStepTitle } from './titleFormatter.js';

import { getSettings } from '../tests/common/settings.js';



const __filename = fileURLToPath(import.meta.url);



// Disable controller-level Allure noise when running scripted scenarios.
const catalogRunFromEnv = process.env.CATALOG_RUN === '1';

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

      if ('$ne' in expected) {
        // Для "$ne: null" считаем валидным только заполненное значение (не null/undefined/пустая строка).
        if (expected.$ne === null) return actual !== null && actual !== undefined && actual !== '';
        return actual !== expected.$ne;
      }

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



function ensureValue(value, message = 'Значение обязательно и не может быть пустым') {
  // Strictly validate template helpers to avoid false/0.
  const isEmptyArray = Array.isArray(value) && value.length === 0;
  const isInvalidNumber =
    typeof value === 'number' && (!Number.isFinite(value) || value === 0);

  if (
    value === undefined ||
    value === null ||
    value === '' ||
    value === false ||
    isEmptyArray ||
    isInvalidNumber
  ) {
    throw new Error(message);
  }

  return value;
}



const templateHelpers = { filterBy, pickRandom, findBy, getByPath, ensure: ensureValue };

const settings = getSettings();
const cleanupEnabledRaw = settings?.cleanup?.enabled;
const cleanupEnabled =
  cleanupEnabledRaw === undefined ||
  cleanupEnabledRaw === true ||
  cleanupEnabledRaw === 1 ||
  String(cleanupEnabledRaw).toLowerCase() === 'true';
const includeAllureRaw = settings?.cleanup?.includeAllure;
const includeAllure =
  includeAllureRaw === true ||
  includeAllureRaw === 1 ||
  String(includeAllureRaw).toLowerCase() === 'true';
// Use settings.cleanup.includeAllure; keep results across catalog scenarios.
const shouldCleanupAllure = !catalogRunFromEnv && cleanupEnabled && includeAllure;
const allureResultsDir = resolveFromRepo('allure-results');
try {
  if (shouldCleanupAllure && fs.existsSync(allureResultsDir)) {
    fs.rmSync(allureResultsDir, { recursive: true, force: true });
  }
} catch {}

const helperReportingConfigMap =
  settings?.scenario?.helperReporting && typeof settings.scenario.helperReporting === 'object'
    ? settings.scenario.helperReporting
    : {};
const DEFAULT_STEP_TIMEOUT_MS = 60000;
const configuredStepTimeout =
  settings?.scenario?.timeouts && Number(settings.scenario.timeouts.defaultStepMs);
const STEP_TIMEOUT_LIMIT_MS =
  typeof configuredStepTimeout === 'number' && isFinite(configuredStepTimeout) && configuredStepTimeout > 0
    ? configuredStepTimeout
    : DEFAULT_STEP_TIMEOUT_MS;

const infraErrorsConfig =
  settings?.scenario?.infraErrors && typeof settings.scenario.infraErrors === 'object'
    ? settings.scenario.infraErrors
    : {};
const infraErrorCodes = Array.isArray(infraErrorsConfig.codes) ? infraErrorsConfig.codes : [];
const infraErrorCodeSet = new Set(
  infraErrorCodes.map(value => String(value || '').toUpperCase()).filter(Boolean)
);
const infraErrorMessageContains = Array.isArray(infraErrorsConfig.messageContains)
  ? infraErrorsConfig.messageContains
      .map(value => String(value || '').toLowerCase())
      .filter(Boolean)
  : [];
const treatHttp5xxAsInfra =
  infraErrorsConfig.treatHttp5xxAsInfra === undefined ||
  infraErrorsConfig.treatHttp5xxAsInfra === true ||
  infraErrorsConfig.treatHttp5xxAsInfra === 1 ||
  String(infraErrorsConfig.treatHttp5xxAsInfra).toLowerCase() === 'true';

const LARGE_RESPONSE_THRESHOLD_BYTES = 1024 * 1024; // 1 MB
const repoRoot = resolveFromRepo('.');
const BALANCE_OVERRIDE_STORE_KEY = '__BALANCE_OVERRIDE_ADDRESSES__';
const BALANCE_OVERRIDE_FILE_PATH = resolveFromRepo(
  'scenarios',
  'PostConditions',
  'balance_override_addresses.jsonl'
);

function resetBalanceOverrideStore() {
  // Комментарий: для каждого сценария начинаем сбор подмен с чистого листа.
  globalThis[BALANCE_OVERRIDE_STORE_KEY] = new Map();
}

function collectBalanceOverrideRecords() {
  const store = globalThis[BALANCE_OVERRIDE_STORE_KEY];
  if (store instanceof Map) return Array.from(store.values());
  if (Array.isArray(store)) return store.slice();
  return [];
}

function normalizeBalanceOverrideRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const addressId =
    record.AddressId ?? record.addressId ?? record.Id ?? record.id ?? null;
  const normalizedAddressId = typeof addressId === 'bigint' ? addressId.toString() : addressId;
  const address = record.Address ?? record.address ?? null;
  const currency = record.Currency ?? record.currency ?? null;
  const merchant = record.Merchant ?? record.merchant ?? null;

  if (normalizedAddressId === null && address === null) return null;
  return {
    AddressId: normalizedAddressId,
    Address: address,
    Currency: currency,
    Merchant: merchant,
  };
}

function appendBalanceOverrideRecords(records, filePath) {
  const normalized = records
    .map(item => normalizeBalanceOverrideRecord(item))
    .filter(Boolean);
  if (!normalized.length) return;

  const unique = new Map();
  for (const item of normalized) {
    const key =
      item.AddressId !== null && item.AddressId !== undefined
        ? String(item.AddressId)
        : String(item.Address || '');
    if (!key) continue;
    if (!unique.has(key)) unique.set(key, item);
  }

  const targetPath = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const lines = Array.from(unique.values())
    .map(item => JSON.stringify(item))
    .join('\n')
    .concat('\n');
  fs.appendFileSync(targetPath, lines, 'utf8');
}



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



function measureSizeInBytes(payload, { pretty = false } = {}) {
  if (payload === undefined || payload === null) return 0;
  try {
    const serialized = JSON.stringify(payload, null, pretty ? 2 : 0);
    return Buffer.byteLength(serialized, 'utf8');
  } catch {
    return 0;
  }
}

function getFileSizeBytes(filePath) {
  try {
    const stats = fs.statSync(filePath);
    return stats?.size ?? 0;
  } catch {
    return 0;
  }
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  let formatted = value >= 10 ? value.toFixed(1) : value.toFixed(2);
  if (formatted.includes('.')) {
    formatted = formatted.replace(/\.?0+$/, '');
  }
  formatted = formatted.replace('.', ',');
  return `${formatted} ${units[unitIndex]}`;
}


function createLargeResponseAttachmentContent({ filePath, folderPath, fileSizeLabel }) {
  const escapeHtmlInline = value =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const escapeForJs = value =>
    JSON.stringify(String(value ?? '')).replace(/</g, '\\u003C').replace(/>/g, '\\u003E');
  const folderDir = folderPath || path.dirname(filePath);
  try {
    const fileName = path.basename(filePath);
    const folderPathJs = escapeForJs(folderDir);
    const filePathJs = escapeForJs(filePath);
    const fileSizePart = fileSizeLabel ? `&nbsp;&nbsp;${escapeHtmlInline(fileSizeLabel)}` : '';
    return `<html><head><style>
body { font-family: Arial, Helvetica, sans-serif; margin: 12px; font-size: 14px; line-height: 1.4; }
.copy-btn { padding: 8px 12px; border: 1px solid #0d6efd; background: #0d6efd; color: #fff; border-radius: 4px; cursor: pointer; width: fit-content; font-size: 13px; margin-top: 10px; }
.copy-notice { margin-top: 6px; font-size: 13px; color: #0a6; min-height: 18px; }
</style></head><body><p>Ответ сохранён как файл-артефакт.</p><p>Файл: <strong>${escapeHtmlInline(
      fileName
    )}</strong>${fileSizePart}</p><p>Путь: ${escapeHtmlInline(
      filePath
    )}</p><button class="copy-btn" onclick="copyResponsePath()">Скопировать путь к директории</button><div id="copy-status" class="copy-notice">&nbsp;</div><script>
function adjustFrameHeight() {
  try {
    const height = document.documentElement.scrollHeight + 20;
    if (window.frameElement) {
      window.frameElement.style.height = height + 'px';
    }
  } catch {}
}
window.addEventListener('load', adjustFrameHeight);
const responseFolderPath = ${folderPathJs};
const responseFilePath = ${filePathJs};
function copyResponsePath() {
  const target = responseFolderPath || responseFilePath;
  if (!target) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(target).then(() => showCopyStatus('Путь скопирован: ' + target)).catch(() => fallbackCopy(target));
  } else {
    fallbackCopy(target);
  }
}
function fallbackCopy(text) {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    showCopyStatus('Путь скопирован: ' + text);
  } catch (err) {
    showCopyStatus('Скопируйте путь вручную: ' + text);
  }
}
function showCopyStatus(message) {
  const box = document.getElementById('copy-status');
  if (box) box.textContent = message;
}
adjustFrameHeight();
</script></body></html>`;
  } catch (err) {
    console.warn('[large-response] Failed to render attachment:', err?.message || err);
    return `Response saved to: ${filePath}`;
  }
}



function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeIgnorePaths(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(item => String(item)).filter(Boolean);
  return [String(value)];
}

function shouldIgnorePath(pathValue, ignorePaths = []) {
  if (!pathValue || !ignorePaths.length) return false;
  for (const raw of ignorePaths) {
    if (!raw) continue;
    const needle = String(raw);
    if (!needle) continue;
    if (pathValue === needle) return true;
    if (pathValue.startsWith(`${needle}.`) || pathValue.startsWith(`${needle}[`)) return true;
  }
  return false;
}

function summarizeErrorValue(value, visited = new Set()) {
  if (isNonEmptyString(value)) return value.trim();
  if (Array.isArray(value)) {
    for (const entry of value) {
      const message = summarizeErrorValue(entry, visited);
      if (message) return message;
    }
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  if (visited.has(value)) return null;
  visited.add(value);

  const fields = [
    'Message',
    'message',
    'ErrorMessage',
    'errorMessage',
    'Error',
    'error',
    'ErrorDetails',
    'errorDetails',
    'ErrorDescription',
    'error_description',
    'Code',
    'code',
  ];
  for (const field of fields) {
    const message = summarizeErrorValue(value[field], visited);
    if (message) {
      if ((field === 'Code' || field === 'code') && !message.startsWith('Code:')) {
        return `Code: ${message}`;
      }
      return message;
    }
  }

  return null;
}

function extractErrorMessage(node) {
  if (!node || typeof node !== 'object') return null;
  const values = [
    node.ErrorMessage,
    node.errorMessage,
    node.Message,
    node.message,
    node.ErrorDescription,
    node.error_description,
    node.Error,
    node.error,
    node.ErrorDetails,
    node.errorDetails,
    node.Errors,
    node.errors,
  ];
  for (const value of values) {
    const message = summarizeErrorValue(value);
    if (message) return message;
  }
  return null;
}

const ERROR_STATUS_VALUES = new Set(['error', 'failed', 'failure']);

function isErrorStatusValue(value) {
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return ERROR_STATUS_VALUES.has(normalized);
}

function findNestedErrorDetails(node, path = '', visited = new Set()) {
  if (!node || typeof node !== 'object') return null;
  if (visited.has(node)) return null;
  visited.add(node);

  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      const childPath = `${path}[${i}]`;
      const found = findNestedErrorDetails(node[i], childPath, visited);
      if (found) return found;
    }
    return null;
  }

  // Ищем пару Error/ErrorDetails в одном объекте.
  const keys = Object.keys(node);
  const errorKey = keys.find(key => key.toLowerCase() === 'error');
  const detailsKey = keys.find(key => key.toLowerCase() === 'errordetails');
  if (errorKey && detailsKey) {
    const errorValue = node[errorKey];
    const detailsValue = node[detailsKey];
    if (isNonEmptyString(errorValue) && isNonEmptyString(detailsValue)) {
      return {
        error: errorValue.trim(),
        details: detailsValue.trim(),
        path: path || 'root',
      };
    }
  }

  for (const key of keys) {
    const childPath = path ? `${path}.${key}` : key;
    const found = findNestedErrorDetails(node[key], childPath, visited);
    if (found) return found;
  }

  return null;
}

function findNestedStatusError(node, path = '', visited = new Set(), options = {}) {
  if (!node || typeof node !== 'object') return null;
  if (visited.has(node)) return null;
  visited.add(node);

  const ignorePaths = options?.ignorePaths || [];
  if (shouldIgnorePath(path, ignorePaths)) return null;

  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      const childPath = `${path}[${i}]`;
      const found = findNestedStatusError(node[i], childPath, visited, options);
      if (found) return found;
    }
    return null;
  }

  const keys = Object.keys(node);
  const statusKey = keys.find(key => key.toLowerCase() === 'status');
  if (statusKey && isErrorStatusValue(node[statusKey])) {
    return {
      status: node[statusKey],
      message: extractErrorMessage(node),
      path: path || 'root',
    };
  }

  for (const key of keys) {
    const childPath = path ? `${path}.${key}` : key;
    const found = findNestedStatusError(node[key], childPath, visited, options);
    if (found) return found;
  }

  return null;
}

function detectStatusError(response, options = {}) {

  if (!response || typeof response !== 'object') return null;
  const resolvedOptions = {
    ...options,
    ignorePaths: normalizeIgnorePaths(options?.ignorePaths || options?.statusCheckIgnorePaths),
  };

  const hasProp = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  const rawStatus = hasProp(response, 'Status')

    ? response.Status

    : hasProp(response, 'status')

    ? response.status

    : undefined;

  const normalized = typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : null;

  if (normalized === 'error') {

    const candidates = [

      response.ErrorMessage,

      response.errorMessage,

      response.Message,

      response.message,

      response.ErrorDescription,

      response.error_description,

      response.Error,

      response.error,

    ];

    const message =

      candidates.find(value => typeof value === 'string' && value.trim().length > 0) ||

      'API вернул Status=Error.';

    return { message };

  }

  // Обнаруживаем вложенные Error/ErrorDetails даже при Status=Success.
  const nestedError = findNestedErrorDetails(response);
  if (nestedError) {
    return {
      message: `В ответе найдено Error/ErrorDetails (${nestedError.path}): ${nestedError.error} / ${nestedError.details}`,
    };
  }

  const nestedStatusError = findNestedStatusError(response, '', new Set(), resolvedOptions);
  if (nestedStatusError) {
    const statusLabel = isNonEmptyString(nestedStatusError.status)
      ? nestedStatusError.status.trim()
      : 'Error';
    const detail = isNonEmptyString(nestedStatusError.message)
      ? `: ${nestedStatusError.message.trim()}`
      : '';
    return {
      message: `Nested item has Status=${statusLabel} at ${nestedStatusError.path}${detail}`,
    };
  }

  if (response.response && response.response !== response && typeof response.response === 'object') {

    return detectStatusError(response.response, resolvedOptions);

  }

  return null;

}

function getValueTypeLabel(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function matchesTypeSpec(value, expectedSpec) {
  if (!expectedSpec) return true;
  const expectedList = Array.isArray(expectedSpec) ? expectedSpec : [expectedSpec];
  const actualType = getValueTypeLabel(value);
  return expectedList.some(item => String(item || '').toLowerCase() === actualType);
}

function validateErrorShape(shape, payload) {
  if (!shape || typeof shape !== 'object') return { ok: true };
  if (!payload || typeof payload !== 'object') {
    return { ok: false, message: 'Ошибка не содержит объекта для проверки errorShape.' };
  }

  if (Array.isArray(shape.required)) {
    for (const path of shape.required) {
      const value = getByPath(payload, path);
      if (value === undefined) {
        return { ok: false, message: `Отсутствует обязательное поле: ${path}` };
      }
    }
  }

  if (shape.type && typeof shape.type === 'object') {
    for (const [path, expectedType] of Object.entries(shape.type)) {
      const value = getByPath(payload, path);
      if (value === undefined) {
        return { ok: false, message: `Отсутствует поле для проверки типа: ${path}` };
      }
      if (!matchesTypeSpec(value, expectedType)) {
        const actualType = getValueTypeLabel(value);
        return {
          ok: false,
          message: `Некорректный тип поля ${path}. Ожидался ${expectedType}, получен ${actualType}`,
        };
      }
    }
  }

  if (shape.match && typeof shape.match === 'object') {
    const matchOk = matchesCriteria(payload, shape.match);
    if (!matchOk) {
      return { ok: false, message: 'Ошибка не соответствует ожидаемым значениям.' };
    }
  }

  if (shape.arrayItems && typeof shape.arrayItems === 'object') {
    for (const [path, expectedType] of Object.entries(shape.arrayItems)) {
      const isWildcard = path.endsWith('.*');
      const targetPath = isWildcard ? path.slice(0, -2) : path;
      const targetValue = getByPath(payload, targetPath);
      if (targetValue === undefined) {
        return { ok: false, message: `Отсутствует поле для проверки массива: ${targetPath}` };
      }

      const validateArray = (list, label) => {
        if (!Array.isArray(list)) {
          return { ok: false, message: `Ожидался массив по пути ${label}` };
        }
        for (const item of list) {
          if (!matchesTypeSpec(item, expectedType)) {
            const actualType = getValueTypeLabel(item);
            return {
              ok: false,
              message: `Некорректный тип элемента в ${label}. Ожидался ${expectedType}, получен ${actualType}`,
            };
          }
        }
        return { ok: true };
      };

      if (isWildcard) {
        if (!targetValue || typeof targetValue !== 'object' || Array.isArray(targetValue)) {
          return { ok: false, message: `Ожидался объект для проверки ${targetPath}` };
        }
        for (const [key, value] of Object.entries(targetValue)) {
          const check = validateArray(value, `${targetPath}.${key}`);
          if (!check.ok) return check;
        }
      } else {
        const check = validateArray(targetValue, targetPath);
        if (!check.ok) return check;
      }
    }
  }

  return { ok: true };
}

function getErrorContext(error) {
  if (!error || typeof error !== 'object') {
    return { httpStatus: null, errorBody: null, errorCode: null, message: '' };
  }
  const response = error.response;
  return {
    httpStatus: response?.status ?? error.status ?? null,
    errorBody: response?.data ?? error.data ?? null,
    errorCode: error.code ?? null,
    message: error.message ? String(error.message) : '',
  };
}

function extractTokenErrorFromPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const directCode = payload.ErrorCode ?? payload.errorCode ?? payload.Error?.Code ?? payload.error?.code;
  if (String(directCode || '').toLowerCase() !== 'tokeninvaliderror') return null;
  return {
    code: String(directCode),
    message:
      payload.ErrorMessage ??
      payload.errorMessage ??
      payload.Error?.Description ??
      payload.error?.message ??
      '',
  };
}

function extractTokenErrorFromResult(result) {
  if (!result || typeof result !== 'object') return null;
  return extractTokenErrorFromPayload(result.response ?? result);
}

function formatMatchFailureDetails(result) {
  if (!result || typeof result !== 'object') return null;
  const items = Array.isArray(result.Items)
    ? result.Items
    : Array.isArray(result.rows)
    ? result.rows
    : Array.isArray(result.Rows)
    ? result.Rows
    : [];
  if (!items.length) {
    const attempts = result.AttemptsUsed ?? result.attemptsUsed ?? null;
    const limit = result.AttemptsLimit ?? result.attemptsLimit ?? null;
    if (attempts || limit) {
      return `Найденных кандидатов нет. Попытки: ${attempts ?? 'n/a'}/${limit ?? 'n/a'}.`;
    }
    return null;
  }
  const candidates = items.slice(0, 5).map(item => {
    const parts = [];
    for (const key of [
      'Id',
      'Status',
      'TxId',
      'FailReason',
      'OrderType',
      'InitiatorType',
      'InitiatorId',
      'Amount',
      'DestinationAddress',
      'SenderAddressesStr',
    ]) {
      const value = item?.[key];
      if (value !== undefined && value !== null && value !== '') {
        parts.push(`${key}=${value}`);
      }
    }
    return parts.join(', ') || JSON.stringify(item);
  });
  const attempts = result.AttemptsUsed ?? result.attemptsUsed ?? null;
  const limit = result.AttemptsLimit ?? result.attemptsLimit ?? null;
  const attemptsText = attempts || limit ? ` Попытки: ${attempts ?? 'n/a'}/${limit ?? 'n/a'}.` : '';
  return `Совпадение не найдено, но получены кандидаты: ${candidates.join(' | ')}.${attemptsText}`;
}

function detectInfraFailure({ httpStatus, errorCode, message }) {
  const statusValue = Number(httpStatus);
  if (treatHttp5xxAsInfra && Number.isFinite(statusValue) && statusValue >= 500) {
    return { isInfra: true, reason: `HTTP ${statusValue}` };
  }
  const normalizedCode = String(errorCode || '').toUpperCase();
  if (normalizedCode && infraErrorCodeSet.has(normalizedCode)) {
    return { isInfra: true, reason: normalizedCode };
  }
  const normalizedMessage = String(message || '').toLowerCase();
  if (normalizedMessage && infraErrorMessageContains.some(item => normalizedMessage.includes(item))) {
    return { isInfra: true, reason: message || normalizedMessage };
  }
  return { isInfra: false, reason: null };
}

function summarizeScenarioEntries(entries = []) {
  // Итоговый статус сценария по статусам шагов.
  const counts = { passed: 0, failed: 0, broken: 0, skipped: 0 };
  for (const entry of entries) {
    const status = entry?.status;
    if (status && Object.prototype.hasOwnProperty.call(counts, status)) counts[status] += 1;
  }
  const hasEntries = entries.length > 0;
  const allPassed = hasEntries && entries.every(entry => entry?.status === 'passed');
  // PASSED только если все шаги завершились PASSED.
  let status = 'skipped';
  if (counts.failed > 0) status = 'failed';
  else if (counts.broken > 0) status = 'broken';
  else if (allPassed) status = 'passed';
  else if (counts.skipped > 0) status = 'skipped';
  else if (counts.passed > 0) status = 'skipped';
  return { status, counts };
}

function writeScenarioStatsFile(targetPath, payload) {
  if (!targetPath) return null;
  // Пишем файл статистики сценария для родительского процесса (catalog).
  const absolutePath = path.isAbsolute(targetPath)
    ? targetPath
    : path.resolve(process.cwd(), targetPath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, JSON.stringify(payload, null, 2), 'utf8');
  return absolutePath;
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

  const args = { file: null, user: null, envFile: null, statsPath: null };

  for (let i = 2; i < argv.length; i++) {

    const a = argv[i];

    if (a === '--file' || a === '-f') args.file = argv[++i];

    else if (a === '--user' || a === '-u') args.user = argv[++i];

    else if (a === '--env' || a === '-e') args.envFile = argv[++i];

    else if (a === '--stats' || a === '--stats-path') args.statsPath = argv[++i];

  }

  if (!args.file) throw new Error('Не указан сценарий: --file <path/to/scenario.yaml>');

  return args;

}



function normalizeScenario(obj) {

  if (obj.steps && obj.execution_order) return obj;

  const stepName = obj.name || 'step';

  return {

    scenario: obj.scenario || obj.name || stepName,
    auth: obj.auth,
    UserType: obj.UserType,
    userType: obj.userType,
    user_type: obj.user_type,
    variables: obj.variables,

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



function applyEnvToProcess(env) {
  if (!env || typeof env !== 'object') return;
  // Подставляем значения из env.txt в process.env для ${env:...} в сценариях.
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || value === null) continue;
    process.env[String(key)] = String(value);
  }
}

function getPinCodeFromEnv(userType) {
  try {
    const env = loadEnv(undefined, { useCache: true, userType });
    return env.PINCODE ?? null;
  } catch {
    return null;
  }
}

function normalizeUserTypeValue(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function resolveUserTypeFromObject(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const raw = obj.UserType ?? obj.userType ?? obj.user_type ?? null;
  return normalizeUserTypeValue(raw);
}

function normalizeAuthModeValue(value) {
  if (value === undefined || value === null) return null;
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return null;
  if (['public', 'publicapi', 'anonymous', 'anon', 'noauth'].includes(normalized)) {
    return 'public';
  }
  return 'session';
}

function resolveAuthModeFromObject(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const raw =
    obj.auth?.mode ??
    (typeof obj.auth === 'string' ? obj.auth : null) ??
    obj.AuthMode ??
    obj.authMode ??
    obj.auth_mode ??
    null;
  return normalizeAuthModeValue(raw);
}

function stripInternalMetaFields(value) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach(stripInternalMetaFields);
    return;
  }
  if (Object.prototype.hasOwnProperty.call(value, '__skipPinCode')) {
    delete value.__skipPinCode;
  }
  if (Object.prototype.hasOwnProperty.call(value, '__meta')) {
    delete value.__meta;
  }
  for (const key of Object.keys(value)) {
    stripInternalMetaFields(value[key]);
  }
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

    const wholeExprMatch = value.match(/^\s*{{([\s\S]*?)}}\s*$/);

    if (wholeExprMatch) {

      const evaluated = evaluateTemplate(wholeExprMatch[1].trim(), vars, helpers);

      return evaluated === undefined ? '' : evaluated;

    }

    return value.replace(/{{([\s\S]*?)}}/g, (_, expr) => {

      const evaluated = evaluateTemplate(expr.trim(), vars, helpers);

      if (evaluated === undefined || evaluated === null) return '';

      if (typeof evaluated === 'object') {

        try {

          return JSON.stringify(evaluated);

        } catch {

          return '';

        }

      }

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
function toArrayValue(value) {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return [value];
  if (typeof value[Symbol.iterator] === 'function') {
    try {
      return Array.from(value);
    } catch {
      return [value];
    }
  }
  if (typeof value === 'object') return Object.values(value);
  return [value];
}

function buildForeachPlan(step, ctx, helpers, stepName) {
  const foreachCfg = step?.foreach;
  if (!foreachCfg) return null;
  const source =
    foreachCfg.items !== undefined
      ? foreachCfg.items
      : foreachCfg.list !== undefined
      ? foreachCfg.list
      : foreachCfg.of;
  if (source === undefined) {
    throw new Error(`foreach.items (??? list/of) ?????????? ? ???? ${stepName}`);
  }
  const resolvedSource = resolveTemplateVars(source, ctx.vars, helpers);
  const items = toArrayValue(resolvedSource).filter(item => item !== undefined);
  if (!items.length && foreachCfg.allowEmpty !== true) {
    throw new Error(`foreach ?????? ??? ???? ${stepName} ????.`);
  }
  return {
    items,
    config: {
      itemVar: foreachCfg.itemVar || foreachCfg.as || 'loopItem',
      indexVar: foreachCfg.indexVar || 'loopIndex',
      labelTemplate: foreachCfg.labelTemplate || foreachCfg.label || null,
      labelField: foreachCfg.labelField || foreachCfg.labelPath || null,
      allowEmpty: foreachCfg.allowEmpty === true,
    },
  };
}

function formatIterationLabel(foreachCfg, ctx, helpers, fallbackIndex) {
  if (!foreachCfg) return null;
  if (foreachCfg.labelTemplate) {
    const evaluated = resolveTemplateVars(foreachCfg.labelTemplate, ctx.vars, helpers);
    if (evaluated === undefined || evaluated === null) return null;
    if (Array.isArray(evaluated)) return evaluated.join(',');
    return String(evaluated);
  }
  if (foreachCfg.labelField) {
    const value = getByPath(ctx.vars[foreachCfg.itemVar], foreachCfg.labelField);
    if (value === undefined || value === null) return null;
    return String(value);
  }
  if (typeof fallbackIndex === 'number') {
    return `#${fallbackIndex + 1}`;
  }
  return null;
}




(async () => {

  const args = parseArgs(process.argv);
  resetBalanceOverrideStore();

  if (args.envFile) process.env.AUTO_ENV_FILE = args.envFile;

  const scenFile = path.isAbsolute(args.file)
    ? args.file
    : path.resolve(process.cwd(), args.file);

  if (!fs.existsSync(scenFile)) {
    throw new Error(`???? ???????? ?? ??????: ${scenFile}`);
  }

  const raw = YAML.parse(fs.readFileSync(scenFile, 'utf8'));
  const scen = normalizeScenario(raw);
  const scenarioUserTypeRaw = resolveUserTypeFromObject(scen);
  const scenarioAuthMode = resolveAuthModeFromObject(scen) || 'session';
  const cliUserRaw = normalizeUserTypeValue(args.user);
  const envUserRaw = normalizeUserTypeValue(process.env.AUTO_USER_TYPE);
  const scenarioUserType = scenarioUserTypeRaw || cliUserRaw || envUserRaw || null;

  // UserType из сценария всегда приоритетнее --user.
  if (scenarioUserType) process.env.AUTO_USER_TYPE = String(scenarioUserType).trim();

  const envVars = loadEnv(undefined, { useCache: false, userType: scenarioUserType || undefined }) || {};
  applyEnvToProcess(envVars);
  const userKey = resolveUserKey(envVars, { userType: scenarioUserType || undefined });
  process.env.AUTO_USER_KEY = userKey;

  const logger = createLogger({});
  const sessionCache = new Map();

  // Основная сессия сценария (по UserType сценария) создаётся один раз.
  let login = null;
  let sessionToken = '';
  if (scenarioAuthMode !== 'public') {
    login = await runnerLogin({ forceRefresh: !catalogRunFromEnv });
    sessionCache.set(userKey || 'common', { ...login, userKey, userType: scenarioUserType });
    sessionToken = login.sessionToken;
  }

  const resolveStepSession = async (stepUserType, stepAuthMode = scenarioAuthMode) => {
    const normalizedStepUserType = normalizeUserTypeValue(stepUserType);
    if (normalizedStepUserType) {
      process.env.AUTO_USER_TYPE = String(normalizedStepUserType).trim();
    } else {
      delete process.env.AUTO_USER_TYPE;
    }
    // AUTO_USER_KEY не меняем: артефакты и отчёты остаются у пользователя сценария.

    const stepEnvVars =
      loadEnv(undefined, { useCache: true, userType: normalizedStepUserType || undefined }) || {};
    applyEnvToProcess(stepEnvVars);
    const stepUserKey = resolveUserKey(stepEnvVars, { userType: normalizedStepUserType || undefined });
    if (stepAuthMode === 'public') {
      return {
        session: { sessionToken: '', loginResponse: null },
        env: stepEnvVars,
        userKey: stepUserKey,
        userType: normalizedStepUserType,
        authMode: 'public',
      };
    }
    const cacheKey = stepUserKey || 'common';
    let stepSession = sessionCache.get(cacheKey);
    if (!stepSession) {
      // Кэшируем сессии по пользователям, чтобы не логиниться на каждом шаге.
      const newLogin = await runnerLogin({ forceRefresh: !catalogRunFromEnv });
      stepSession = { ...newLogin, userKey: stepUserKey, userType: normalizedStepUserType };
      sessionCache.set(cacheKey, stepSession);
    }
    return {
      session: stepSession,
      env: stepEnvVars,
      userKey: stepUserKey,
      userType: normalizedStepUserType,
      authMode: 'session',
    };
  };

  await loadControllers();

  const scenName = scen.scenario || path.basename(scenFile, '.yaml');
  const scenarioNameSafe =
    sanitizeSegment(scen.scenario || scenName || 'scenario', 'scenario');

  const userArtifactsKey = userKey || (args.user || 'user').trim() || 'user';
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
  ctx.vars.authMode = scenarioAuthMode;

  const envLoginEmail = envVars.LOGIN_EMAIL || envVars.login_email;
  const userScopeForReports =
    scenarioAuthMode === 'public'
      ? 'public_api'
      : envLoginEmail ||
        login?.loginResponse?.User?.Email ||
        login?.loginResponse?.Email ||
        login?.loginResponse?.UserName ||
        userKey ||
        'session';

  setAllureUserScope(userScopeForReports);
  const sanitizedUserScopeValue = sanitizeUserScopeValue(userScopeForReports);

  const runStartedAt = Date.now();
  const statsFileTarget = args.statsPath || null;

  const htmlReportEntries = [];

  let stepCounter = 0;

  let failureOccurred = false;



  for (const stepName of scen.execution_order) {

    const step = scen.steps[stepName];

    if (!step.use) continue;



    const alwaysRun = step?.alwaysRun === true;

    if (failureOccurred && !alwaysRun) {
      const orderIndex = ++stepCounter;
      const skipTitleSource = step.title || stepName;
      const formattedSkipTitle = formatStepTitle(skipTitleSource);
      const skipTitleText = formattedSkipTitle.text || skipTitleSource;
      const skipTitleHtml = formattedSkipTitle.html || skipTitleText;
      logger.warn(`[skip] ${stepName} пропущен из-за предыдущей ошибки`);
      htmlReportEntries.push({
        order: orderIndex,
        title: skipTitleText,
        titleHtml: formattedSkipTitle.html || skipTitleText,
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
            name: `[${String(orderIndex).padStart(3, '0')}] ${skipTitleText}`,
            fullName: `${scen.scenario} / ${skipTitleText}`,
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

    const stepUserTypeRaw = resolveUserTypeFromObject(step);
    const stepUserType = stepUserTypeRaw || scenarioUserType || null;
    const stepAuthMode = resolveAuthModeFromObject(step) || scenarioAuthMode;
    // Переключаем пользователя для шага (если указан), сессия берётся из кэша.
    const stepContext = await resolveStepSession(stepUserType, stepAuthMode);
    sessionToken = stepContext.session.sessionToken || '';
    ctx.sessionToken = sessionToken;
    ctx.vars.sessionToken = sessionToken;
    ctx.vars.authMode = stepAuthMode;

    const ep = await getEndpointById(step.use);
    if (!ep) throw new Error(`Endpoint ?? ??????: ${step.use}`);

    const varName = step.saveAs || stepName;
    const foreachPlan = buildForeachPlan(step, ctx, templateHelpers, stepName);
    const iterationEntries = foreachPlan
      ? foreachPlan.items.map((item, index) => ({ item, index }))
      : [{ item: null, index: 0 }];

    // Если foreach пуст — фиксируем skipped, чтобы статистика была корректной.
    if (foreachPlan && iterationEntries.length === 0) {
      const orderIndex = ++stepCounter;
      const skipTitleSource = step.title || stepName;
      const formattedSkipTitle = formatStepTitle(skipTitleSource);
      const skipTitleText = formattedSkipTitle.text || skipTitleSource;
      const skipTitleHtml = formattedSkipTitle.html || skipTitleText;
      const skipReason = 'Шаг пропущен: foreach пуст.';
      logger.warn(`[skip] ${stepName} пропущен: foreach пуст`);
      htmlReportEntries.push({
        order: orderIndex,
        title: skipTitleText,
        titleHtml: skipTitleHtml,
        endpoint: step.use || stepName,
        status: 'skipped',
        startedAtIso: null,
        durationMs: 0,
        request: null,
        response: null,
        errorMessage: skipReason,
        downloadFile: null,
        skipReason: skipReason,
      });
      if (step.title) {
        writeTestResult(
          {
            name: `[${String(orderIndex).padStart(3, '0')}] ${skipTitleText}`,
            fullName: `${scen.scenario} / ${skipTitleText}`,
            status: 'skipped',
            labels: [
              { name: 'suite', value: scen.scenario },
              { name: 'subSuite', value: scen.scenario },
              { name: 'ep', value: step.use || stepName },
            ],
            description: 'Шаг пропущен: foreach пуст.',
            attachments: [],
          },
          { startedAt: Date.now(), durationMs: 0 }
        );
      }
      ctx.vars[varName] = [];
      continue;
    }

    const iterationResults = foreachPlan ? [] : null;
    let lastCleanRes = null;
    const originalItemVarValue = foreachPlan ? ctx.vars[foreachPlan.config.itemVar] : undefined;
    const originalIndexVarValue = foreachPlan ? ctx.vars[foreachPlan.config.indexVar] : undefined;

    const isScenarioHelperCall = ep.meta?.domain === 'ScenarioHelper';
    const helperCfg = getHelperReportingConfig(ep.meta?.domain);
    const helperEnabled = helperCfg.enabled !== false;

    for (const { item, index } of iterationEntries) {
      if (foreachPlan) {
        ctx.vars[foreachPlan.config.itemVar] = item;
        ctx.vars[foreachPlan.config.indexVar] = index;
      }

      const iterationLabelRaw = foreachPlan
        ? formatIterationLabel(foreachPlan.config, ctx, templateHelpers, index)
        : null;
      const iterationLabel = foreachPlan ? iterationLabelRaw || `#${index + 1}` : null;
      const iterationStepName = foreachPlan ? `${stepName}[${iterationLabel}]` : stepName;
      const iterationTitle =
        step.title && foreachPlan ? `${step.title} [${iterationLabel}]` : step.title;

      const iterationFileSegment = foreachPlan
        ? `${stepName}_${sanitizeSegment(iterationLabel || `iter_${index + 1}`, `iter_${index + 1}`)}`
        : stepName;
      const responseArtifactPath = path.join(artifactsDir, `${iterationFileSegment}_response.json`);
      const responseArtifactInfo = {
        absolutePath: responseArtifactPath,
        relativePath: path.relative(repoRoot, responseArtifactPath).replace(/\\/g, '/'),
        folderPath: path.dirname(responseArtifactPath),
        fileName: path.basename(responseArtifactPath),
        sizeBytes: 0,
        sizeLabel: '',
      };

      logger.info(`[run] ${iterationStepName}`);

      const orderIndex = ++stepCounter;

      let payload = step.request?.body
        ? JSON.parse(JSON.stringify(step.request.body))
        : {};

      payload = substitute(payload, { sessionToken });
      const injectedFields = new Set();
      const skipPinSetting = step.request?.skipPinCode;
      const swaggerSource = stepAuthMode === 'public' ? 'public' : 'front';
      const pinContract = await getRequestFieldContract(ep.meta?.path, 'PinCode', {
        method: ep.meta?.method || 'POST',
        swaggerSource,
      });
      const pinContractLabel = `${String(ep.meta?.method || 'POST').toUpperCase()} ${
        pinContract.normalizedPath || ep.meta?.path || step.use
      }`;
      const hasMeaningfulValue = value =>
        !(value === undefined || value === null || value === '');

      const tokenProvided =
        Object.prototype.hasOwnProperty.call(payload, 'Token') && hasMeaningfulValue(payload.Token);
      if (stepAuthMode !== 'public' && !tokenProvided) {
        payload.Token = sessionToken;
        injectedFields.add('Token');
      }

      payload = resolveTemplateVars(payload, ctx.vars, templateHelpers);
      const tokenManagedByRunner =
        stepAuthMode !== 'public' &&
        (injectedFields.has('Token') ||
          (Object.prototype.hasOwnProperty.call(payload, 'Token') && payload.Token === sessionToken));

      const shouldSkipPin = skipPinSetting === true;
      const pinProvided = Object.prototype.hasOwnProperty.call(payload, 'PinCode');
      if (shouldSkipPin && pinContract.knownPath && !pinContract.fieldAllowed) {
        throw new Error(`skipPinCode нельзя использовать для ${pinContractLabel}: PinCode отсутствует в Swagger contract.`);
      }
      if (shouldSkipPin && pinProvided) {
        throw new Error(`PinCode нельзя передавать вместе с skipPinCode для ${pinContractLabel}.`);
      }
      if (pinProvided && pinContract.knownPath && !pinContract.fieldAllowed) {
        throw new Error(`PinCode отсутствует в Swagger contract для ${pinContractLabel}.`);
      }
      if (stepAuthMode !== 'public' && !shouldSkipPin && !pinProvided && pinContract.fieldAllowed) {
        const pinFromEnv = getPinCodeFromEnv(stepUserType) ?? '';
        if (pinFromEnv !== '') {
          payload.PinCode = pinFromEnv;
        }
      }
      if (shouldSkipPin) {
        payload.__skipPinCode = true;
      }

      const skipTimeoutCfg = step.skipOnTimeout;
      const skipTimeoutEnabled =
        skipTimeoutCfg === true ||
        (skipTimeoutCfg && typeof skipTimeoutCfg === 'object' && skipTimeoutCfg.enabled !== false);
      const customLimitMs =
        skipTimeoutEnabled && typeof skipTimeoutCfg === 'object' && Number(skipTimeoutCfg.timeoutMs) > 0
          ? Number(skipTimeoutCfg.timeoutMs)
          : null;
      const timeoutLimit =
        skipTimeoutEnabled && customLimitMs
          ? customLimitMs
          : skipTimeoutEnabled
          ? STEP_TIMEOUT_LIMIT_MS
          : null;
      const formatTimeoutReason = actualMs => {
        const limitSeconds = timeoutLimit ? Math.round(timeoutLimit / 100) / 10 : null;
        const durationSeconds =
          typeof actualMs === 'number' ? Math.round(actualMs / 100) / 10 : null;
        if (typeof skipTimeoutCfg === 'object' && skipTimeoutCfg.reason) {
          return skipTimeoutCfg.reason;
        }
        if (durationSeconds !== null && limitSeconds !== null) {
          return `Шаг выполнялся ${durationSeconds} сек и превышает лимит ${limitSeconds} сек.`;
        }
        if (limitSeconds !== null) {
          return `Шаг превышает лимит ${limitSeconds} сек.`;
        }
        return 'Шаг превышает допустимое время выполнения.';
      };

      let forcedStepStatus = null;
      let forcedSkipReason = null;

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
      const applyMeta = updater => {
        if (!canAttachMeta || typeof updater !== 'function') return;
        const meta = payload.__meta && typeof payload.__meta === 'object' ? payload.__meta : {};
        updater(meta);
        payload.__meta = meta;
        metaApplied = true;
      };
      const attachMeta = () => {
        applyMeta(meta => {
          meta.authMode = stepAuthMode;
          meta.swaggerSource = swaggerSource;
        });
        if (canAttachMeta && step.responseFile) {
          const rfCfg =
            typeof step.responseFile === 'object' && step.responseFile !== null
              ? step.responseFile
              : {};
          const desiredResponseType =
            rfCfg.responseType || (rfCfg.encoding === 'binary' ? 'arraybuffer' : null);
          if (desiredResponseType) {
            applyMeta(meta => {
              meta.responseType = meta.responseType || desiredResponseType;
            });
          }
        }
        if (timeoutLimit) {
          applyMeta(meta => {
            meta.timeoutMs = timeoutLimit;
          });
        }
      };

      attachMeta();
      try {
        result = await ep.execute(payload);
      } catch (err) {
        error = err;
      }

      const isTokenInvalidError = err => {
        const message = String(err?.message || '').toLowerCase();
        return message.includes('tokeninvaliderror');
      };
      const isUnauthorizedError = err => {
        const status = Number(
          err?.response?.status ??
            err?.status ??
            err?.statusCode ??
            err?.response?.data?.statusCode ??
            NaN
        );
        if (status === 401) return true;
        const message = String(err?.message || '').toLowerCase();
        return message.includes('401') && message.includes('unauthorized');
      };
      const tokenErrorFromResult = extractTokenErrorFromResult(result);
      if (tokenErrorFromResult && !error) {
        error = new Error(tokenErrorFromResult.message || tokenErrorFromResult.code || 'TokenInvalidError');
      }
      if (
        error &&
        stepAuthMode !== 'public' &&
        tokenManagedByRunner &&
        (isTokenInvalidError(error) || isUnauthorizedError(error))
      ) {
        // Retry once when the session token expired in body-level errors or direct HTTP 401 responses.
        try {
          logger.warn(`[auth-refresh] ${iterationStepName}: refreshing session token`);
          const refreshed = await runnerLogin({ forceRefresh: true });
          const cacheKey = stepContext.userKey || 'common';
          sessionCache.set(cacheKey, { ...refreshed, userKey: stepContext.userKey, userType: stepUserType });
          sessionToken = refreshed.sessionToken;
          ctx.sessionToken = sessionToken;
          ctx.vars.sessionToken = sessionToken;
          ctx.vars.authMode = stepAuthMode;
          payload.Token = sessionToken;
          attachMeta();
          result = await ep.execute(payload);
          error = extractTokenErrorFromResult(result);
          if (error) {
            error = new Error(error.message || error.code || 'TokenInvalidError');
          }
        } catch (refreshErr) {
          error = refreshErr;
        }
      }

      if (metaApplied && payload && typeof payload === 'object') {
        delete payload.__meta;
      }
      if (payload && typeof payload === 'object') {
        stripInternalMetaFields(payload);
      }

      const durationMs = Date.now() - started;
      const axiosTimedOut = Boolean(error && error.code === 'ECONNABORTED');
      if (timeoutLimit && skipTimeoutEnabled && axiosTimedOut) {
        forcedStepStatus = 'skipped';
        forcedSkipReason = formatTimeoutReason(durationMs);
        logger.warn(`[timeout-skip] ${iterationStepName}: ${forcedSkipReason}`);
        error = null;
      } else if (
        timeoutLimit &&
        skipTimeoutEnabled &&
        durationMs > timeoutLimit &&
        forcedStepStatus !== 'skipped'
      ) {
        forcedStepStatus = 'skipped';
        forcedSkipReason = formatTimeoutReason(durationMs);
        logger.warn(`[timeout-skip] ${iterationStepName}: ${forcedSkipReason}`);
      }
      const errorContext = getErrorContext(error);
      const httpStatus = errorContext.httpStatus;
      const errorBody = errorContext.errorBody;
      const errorCode = errorContext.errorCode;
      const cleanRes = result?.response ?? result ?? errorBody;
      const responseSizeBytes = measureSizeInBytes(cleanRes, { pretty: true });
      const responseTooLarge = responseSizeBytes > LARGE_RESPONSE_THRESHOLD_BYTES;
      const sanitizedResponse =
        !responseTooLarge && cleanRes !== undefined ? sanitizeForReporting(cleanRes) : null;
      const responseForReports =
        !responseTooLarge && sanitizedResponse !== undefined
          ? sanitizedResponse
          : responseTooLarge
          ? null
          : { error: error?.message };
      writeJson(responseArtifactPath, cleanRes ?? {});
      const responseFileSizeBytes = getFileSizeBytes(responseArtifactPath);
      const responseFileSizeLabel = formatBytes(responseFileSizeBytes);
      responseArtifactInfo.sizeBytes = responseFileSizeBytes;
      responseArtifactInfo.sizeLabel = responseFileSizeLabel;
      if (responseTooLarge) {
        logger.info(
          `[response] ${iterationStepName}: response ${responseSizeBytes} bytes saved to ${responseArtifactPath}`
        );
      }
      const responseLinkInfo = responseTooLarge ? responseArtifactInfo : null;
      const rawErrorMessage =
        (error && (errorContext.message || errorBody?.ErrorMessage || errorBody?.error)) || '';
      let expectedErrorNote = null;
      let expectedErrorMatched = false;
      let infraFailureNote = null;

      if (error) {
        const infraCheck = detectInfraFailure({ httpStatus, errorCode, message: rawErrorMessage });
        if (infraCheck.isInfra) {
          forcedStepStatus = 'broken';
          infraFailureNote = infraCheck.reason || 'Infrastructure error';
        }
      }

      const expectConfig = step.expect && typeof step.expect === 'object' ? step.expect : null;
      const hasExpectations =
        expectConfig &&
        (expectConfig.errorContains ||
          expectConfig.httpStatus !== undefined ||
          expectConfig.errorShape);
      const expectModeRaw = expectConfig ? (expectConfig.mode || expectConfig.expectMode) : null;
      const expectMode = expectModeRaw ? String(expectModeRaw).toLowerCase() : null;
      const requireError =
        Boolean(expectConfig && expectConfig.requireError === true) || expectMode === 'strict';
      if (!forcedStepStatus && hasExpectations) {
        if (!error) {
          if (requireError) {
            error = new Error('Ожидалась ошибка, но запрос выполнился успешно.');
          }
        } else {
          const failures = [];

          if (expectConfig.httpStatus !== undefined) {
            const expectedList = Array.isArray(expectConfig.httpStatus)
              ? expectConfig.httpStatus
              : [expectConfig.httpStatus];
            const normalizedExpected = expectedList
              .map(value => Number(value))
              .filter(value => Number.isFinite(value));
            const actualStatus = Number(httpStatus);
            if (normalizedExpected.length === 0) {
              failures.push('Некорректно задан expect.httpStatus.');
            } else if (!Number.isFinite(actualStatus)) {
              failures.push(`Ожидался HTTP статус ${normalizedExpected.join(', ')}, но статус отсутствует.`);
            } else if (!normalizedExpected.includes(actualStatus)) {
              failures.push(
                `Ожидался HTTP статус ${normalizedExpected.join(', ')}, получен ${actualStatus}.`
              );
            }
          }

          if (expectConfig.errorShape) {
            const shapeCheck = validateErrorShape(expectConfig.errorShape, errorBody);
            if (!shapeCheck.ok) {
              failures.push(shapeCheck.message || 'Ошибка не соответствует errorShape.');
            }
          }

          if (expectConfig.errorContains) {
            const expectedPatterns = Array.isArray(expectConfig.errorContains)
              ? expectConfig.errorContains
              : [expectConfig.errorContains];
            const normalizedMessage = String(rawErrorMessage || '').toLowerCase();
            const matched = expectedPatterns.some(pattern => {
              if (!pattern) return false;
              if (pattern instanceof RegExp) {
                return pattern.test(rawErrorMessage || '');
              }
              return normalizedMessage.includes(String(pattern).toLowerCase());
            });
            if (!matched) {
              failures.push('Сообщение ошибки не содержит ожидаемый текст.');
            } else {
              expectedErrorNote = rawErrorMessage || 'Ожидаемая ошибка';
            }
          }

          if (failures.length === 0) {
            expectedErrorMatched = true;
            if (!expectedErrorNote) {
              expectedErrorNote = rawErrorMessage || 'Ожидаемая ошибка';
            }
            logger.warn(`[expected-error] ${iterationStepName}: ${expectedErrorNote}`);
            error = null;
          } else {
            error = new Error(failures.join(' '));
          }
        }
      }

      if (foreachPlan) {
        iterationResults.push(cleanRes);
      } else {
        lastCleanRes = cleanRes;
      }

      const requestForReports = sanitizeForReporting(payload);
      for (const injectedField of injectedFields) {
        if (requestForReports && typeof requestForReports === 'object') {
          delete requestForReports[injectedField];
        }
      }
      const executedAtIso = new Date(started).toISOString();

      if (
        !error &&
        forcedStepStatus !== 'skipped' &&
        !expectedErrorMatched &&
        cleanRes &&
        typeof cleanRes === 'object'
      ) {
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
            // Позволяем сценариям задавать своё сообщение при отсутствии match.
            const customMessage =
              step.expect?.matchedErrorMessage ||
              step.expect?.matchedMessage ||
              cleanRes.matchedErrorMessage ||
              cleanRes.MatchedErrorMessage ||
              formatMatchFailureDetails(cleanRes);
            error = new Error(
              customMessage || 'Ожидалось, что запрос найдёт сущность, но этого не произошло.'
            );
          } else if (expectedMatch === false && matchedValue) {
            error = new Error('Ожидалось отсутствие совпадения, однако оно произошло.');
          } else if (expectedMatch === undefined && requireMatch && !matchedValue) {
            const detailedMatchMessage =
              cleanRes.matchedErrorMessage ||
              cleanRes.MatchedErrorMessage ||
              formatMatchFailureDetails(cleanRes);
            if (detailedMatchMessage) {
              error = new Error(detailedMatchMessage);
            } else
            error = new Error('Найти сущность по заданным условиям не удалось, хотя она должна существовать.');
          }
        }
      }

      const downloadFilePath = writeResponseFileIfNeeded({
        step,
        cleanResponse: cleanRes,
        scenarioSafeName: scenarioNameSafe,
        userScope: sanitizedUserScopeValue,
        executedAt: executedAtIso,
        stepName: iterationStepName,
      });
      if (downloadFilePath) {
        logger.info(`[download] ${iterationStepName}: ${downloadFilePath}`);
      }

      if (!error && forcedStepStatus !== 'skipped' && !expectedErrorMatched) {
        const logicalStatus = detectStatusError(cleanRes, {
          ignorePaths: step?.statusCheckIgnorePaths,
        });
        if (logicalStatus) {
          forcedStepStatus = 'broken';
          error = new Error(logicalStatus.message);
        }
      }
      if (forcedStepStatus === 'skipped' && forcedSkipReason) {
        error = null;
      }

      const stepStatus = forcedStepStatus || (error ? 'failed' : 'passed');
      const reportErrorMessage =
        forcedStepStatus === 'skipped'
          ? forcedSkipReason
          : forcedStepStatus === 'broken'
          ? infraFailureNote || error?.message
          : error?.message || null;
      const reportSkipReason = forcedStepStatus === 'skipped' ? forcedSkipReason : null;
      const reportError =
        forcedStepStatus === 'skipped' && forcedSkipReason
          ? new Error(forcedSkipReason)
          : forcedStepStatus === 'broken' && infraFailureNote
          ? new Error(infraFailureNote)
          : error;
      const controllerLabel = targetControllerLabel || ep.meta?.domain || 'Unknown';

      const displayTitleSource = iterationTitle || iterationStepName;
      const formattedTitle = formatStepTitle(displayTitleSource);
      const resolvedTitleText = formattedTitle.text || displayTitleSource;
      const resolvedTitleHtml = formattedTitle.html || resolvedTitleText;

      htmlReportEntries.push({
        order: orderIndex,
        title: resolvedTitleText,
        titleHtml: resolvedTitleHtml,
        endpoint: displayEndpoint,
        targetEndpoint: targetEndpointLabel,
        targetController: targetControllerLabel || null,
        targetPath: ep.meta?.path || null,
        status: stepStatus,
        startedAtIso: executedAtIso,
        durationMs,
        request: requestForReports,
        response: responseTooLarge ? null : responseForReports,
        responseLink: responseLinkInfo,
        errorMessage: reportErrorMessage,
        downloadFile: downloadFilePath ? downloadFilePath.replace(/\\/g, '/') : null,
        skipReason: reportSkipReason,
      });

      if (step.title) {
        const reqAtt = writeAttachment('Request', requestForReports, 'application/json');
        const respAtt = responseTooLarge
          ? writeAttachment(
              'Response (large)',
              createLargeResponseAttachmentContent({
                filePath: responseArtifactPath,
                folderPath: responseArtifactInfo.folderPath,
                fileSizeLabel: responseArtifactInfo.sizeLabel,
              }),
              'text/html'
            )
          : writeAttachment('Response', responseForReports, 'application/json');

        const allureParameters = [
          { name: 'Порядок', value: String(orderIndex) },
          { name: 'Запуск (UTC)', value: executedAtIso },
          { name: 'Endpoint', value: displayEndpoint },
        ];
        if (targetEndpointLabel) {
          allureParameters.push({ name: 'Реальный endpoint', value: targetEndpointLabel });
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

        const orderLabel = String(orderIndex).padStart(3, '0');
        const allureNameBase = resolvedTitleText || iterationStepName;
        const allureName = `[${orderLabel}] ${allureNameBase}`;
        const allureFullName = `${scen.scenario} / [${orderLabel}] ${resolvedTitleText || iterationStepName}`;
        writeTestResult(
          {
            name: allureName,
            fullName: allureFullName,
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
          { startedAt: started, durationMs, error: reportError }
        );
      }

      logger.info(`[done] ${iterationStepName} (${durationMs} ms)`);

      if (error) {
        // Allow per-iteration soft failures when requested by the scenario.
        if (step?.continueOnError === true) {
          logger.warn(`[continue] ${iterationStepName}: ${error.message}`);
        } else {
          failureOccurred = true;
          break;
        }
      }
    }

    if (foreachPlan) {
      ctx.vars[varName] = iterationResults;
      ctx.vars[foreachPlan.config.itemVar] = originalItemVarValue;
      ctx.vars[foreachPlan.config.indexVar] = originalIndexVarValue;
    } else {
      ctx.vars[varName] = lastCleanRes;
    }

  }



  const runFinishedAt = Date.now();

  let htmlReportPath = null;
  let statsReportPath = null;
  let statsFilePath = null;

  try {

    htmlReportPath = saveHtmlReport({

      scenarioName: scen.scenario || scenName,

      entries: htmlReportEntries,

      startedAt: runStartedAt,

      finishedAt: runFinishedAt,

      userScope: userScopeForReports,

    });

    if (htmlReportPath) {
      logger.info(`[report] HTML saved: ${htmlReportPath}`);
    }

  } catch (reportError) {

    logger.warn(`[report] Не удалось сохранить HTML-отчёт: ${reportError.message}`);

  }

  const scenarioSummary = summarizeScenarioEntries(htmlReportEntries);
  const scenarioStatus = scenarioSummary.status;

  if (scenarioStatus === 'failed' || scenarioStatus === 'broken') {
    const balanceOverrides = collectBalanceOverrideRecords();
    if (balanceOverrides.length) {
      // Комментарий: пишем адреса с подменённым балансом для пост-обработки.
      appendBalanceOverrideRecords(balanceOverrides, BALANCE_OVERRIDE_FILE_PATH);
    }
  }

  if (statsFileTarget) {
    try {
      const scenarioDurationMs = Math.max(1, runFinishedAt - runStartedAt);
      const scenarioFileRel = path.relative(repoRoot, scenFile).replace(/\\/g, '/');
      const scenarioName = scen.scenario || scenName;
      const scenarioExitCode = (scenarioStatus === 'failed' || scenarioStatus === 'broken') ? 1 : 0;

      // Передаём путь к детальному HTML-отчёту для сводной статистики каталога.
      statsFilePath = writeScenarioStatsFile(statsFileTarget, {
        name: scenarioName,
        file: scenarioFileRel,
        startedAt: runStartedAt,
        finishedAt: runFinishedAt,
        durationMs: scenarioDurationMs,
        status: scenarioStatus,
        exitCode: scenarioExitCode,
        htmlReportPath: htmlReportPath || null,
      });
      if (statsFilePath) {
        logger.info(`[report] Scenario stats file: ${statsFilePath}`);
      }
    } catch (statsFileError) {
      logger.warn(`[report] Не удалось записать stats файл сценария: ${statsFileError.message}`);
    }
  }

  if (!catalogRunFromEnv) {
    try {
      const scenarioDurationMs = Math.max(1, runFinishedAt - runStartedAt);
      const scenarioFileRel = path.relative(repoRoot, scenFile).replace(/\\/g, '/');
      const scenarioExitCode = (scenarioStatus === 'failed' || scenarioStatus === 'broken') ? 1 : 0;

      // Формируем сводный отчет по сценариям за одну сессию.
      statsReportPath = saveScenarioStatisticsReport({
        sessionName: scenName,
        runs: [
          {
            name: scenName,
            file: scenarioFileRel,
            startedAt: runStartedAt,
            finishedAt: runFinishedAt,
            durationMs: scenarioDurationMs,
            status: scenarioStatus,
            exitCode: scenarioExitCode,
            // Ссылка на детальный HTML-отчёт на странице статистики сценариев.
            htmlReportPath: htmlReportPath || null,
          },
        ],
        startedAt: runStartedAt,
        finishedAt: runFinishedAt,
        userScope: userScopeForReports,
        sourceLabel: scenarioFileRel,
      });
      if (statsReportPath) {
        logger.info(`[report] Scenario statistics saved: ${statsReportPath}`);
      }
    } catch (statsError) {
      logger.warn(`[report] Не удалось сохранить статистику сценариев: ${statsError.message}`);
    }
  }



  logger.info('Artifacts dir: ' + artifactsDir);

  if (htmlReportPath) {

    const normalized = htmlReportPath.replace(/\\/g, '/');

    logger.info(`HTML report: file:///${normalized}`);

  } else {

    logger.info('HTML report: disabled or not generated.');

  }

})().catch(err => {
  console.error('Ошибка:', err);
  process.exitCode = 1;
});

