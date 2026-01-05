import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { resolveFromRepo } from '../lib/common/env.js';
import { ensureDirectory, writeText } from '../lib/common/files.js';
import { sanitizeForReporting } from '../tests/common/reportSanitizer.js';

let USER_SCOPE = null;
function sanitize(name) { return String(name || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '_') || 'user'; }
function resultsDir() {
  const base = resolveFromRepo('allure-results');
  if (USER_SCOPE) return resolveFromRepo('allure-results', sanitize(USER_SCOPE));
  return base;
}

export function setAllureUserScope(user) { USER_SCOPE = user || null; }

function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
    (c ^ crypto.randomBytes(1)[0] & 15 >> c / 4).toString(16)
  );
}

export function ensureAllureDir() {
  const dir = resultsDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export function writeAttachment(name, content, type = 'text/plain') {
  ensureAllureDir();
  const source = `${uuid()}-attachment` + (type.includes('json') ? '.json' : (type.includes('html') ? '.html' : '.txt'));
  const full = path.join(resultsDir(), source);
  const normalized = (content && typeof content === 'object') ? sanitizeForReporting(content) : content;
  if (normalized && typeof normalized === 'object') {
    writeText(full, JSON.stringify(normalized, null, 2));
  } else {
    writeText(full, String(normalized ?? ''));
  }
  return { name, type, source };
}

export function writeTestResult({ name, fullName, status, labels = [], attachments = [], parameters = [], description = '' }, { error, startedAt, durationMs } = {}) {
  ensureAllureDir();
  const id = uuid();
  const start = Number(startedAt) || Date.now();
  let stop;
  if (typeof durationMs === 'number' && isFinite(durationMs)) {
    const d = Math.max(1, Math.floor(durationMs));
    stop = start + d;
  } else {
    stop = start + 1;
  }

  const result = {
    uuid: id,
    name,
    fullName: fullName || name,
    status: status || (error ? 'failed' : 'passed'),
    stage: 'finished',
    statusDetails: error ? { message: error.message, trace: error.stack } : undefined,
    labels,
    parameters,
    description,
    attachments,
    start,
    stop,
  };
  const filePath = path.join(resultsDir(), `${id}-result.json`);
  fs.writeFileSync(filePath, JSON.stringify(result, null, 2), 'utf8');
  return { id, filePath };
}

/* --------------  NEW  -------------- */
export function writeAllureEnvironment(env) {
  ensureAllureDir();
  const lines = [
    `AUTH_SERVER=${env.AUTH_SERVER || ''}`,
    `LOGIN_EMAIL=${env.LOGIN_EMAIL || ''}`,
    `KEY_PATH=${env.KEY_PATH || ''}`
  ].filter(Boolean);
  const filePath = path.join(resultsDir(), 'environment.properties');
  fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
}
