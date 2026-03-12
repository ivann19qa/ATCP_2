import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const repoRoot = path.resolve(__dirname, '..', '..');
export const defaultEnvPath = path.join(repoRoot, 'env.txt');

let cachedEnv = null;
let cachedEnvKey = null;

const USER_TYPE_ENV_KEY = 'AUTO_USER_TYPE';

function parseEnvFile(content) {
  const env = {};
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separatorIndex = line.indexOf('=');
    if (separatorIndex === -1) continue;
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    if (key) env[key] = value;
  }

  return env;
}

function normalizeUserType(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
  if (!cleaned || cleaned === 'root' || cleaned === 'common' || cleaned === 'default') return null;
  return cleaned;
}

function sanitizeUserKey(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  const cleaned = raw.replace(/[^a-z0-9._-]+/g, '_').replace(/_+/g, '_');
  return cleaned || 'common';
}

function getEnvValue(env, key) {
  if (!env || !key) return undefined;
  if (Object.prototype.hasOwnProperty.call(env, key)) return env[key];
  const upper = String(key).toUpperCase();
  if (Object.prototype.hasOwnProperty.call(env, upper)) return env[upper];
  const found = Object.keys(env).find((k) => k.toUpperCase() === upper);
  return found ? env[found] : undefined;
}

function resolveLegacyUserPrefix(alias) {
  const raw = String(alias ?? '').trim().toLowerCase();
  if (!raw) return null;
  const match = raw.match(/^user(\d+)$/i) || raw.match(/^(\d+)$/);
  return match ? match[1] : null;
}

function resolveUserOverrides(env, userType) {
  const normalized = normalizeUserType(userType);
  if (!normalized) return null;

  const aliasKey = normalized.toUpperCase();
  const keys = {
    login: `USER_${aliasKey}_LOGIN_EMAIL`,
    keyPath: `USER_${aliasKey}_KEY_PATH`,
    pin: `USER_${aliasKey}_PINCODE`,
  };

  let loginEmail = getEnvValue(env, keys.login);
  let keyPath = getEnvValue(env, keys.keyPath);
  let pinCode = getEnvValue(env, keys.pin);

  if (!loginEmail || !keyPath || !pinCode) {
    const legacyPrefix = resolveLegacyUserPrefix(normalized);
    if (legacyPrefix) {
      loginEmail = loginEmail || getEnvValue(env, `${legacyPrefix}LOGIN_EMAIL`);
      keyPath = keyPath || getEnvValue(env, `${legacyPrefix}KEY_PATH`);
      pinCode = pinCode || getEnvValue(env, `${legacyPrefix}PINCODE`);
    }
  }

  const missing = [];
  if (!loginEmail) missing.push(keys.login);
  if (!keyPath) missing.push(keys.keyPath);
  if (!pinCode) missing.push(keys.pin);
  if (missing.length) {
    throw new Error(`Не найдены настройки пользователя "${normalized}" в env.txt: ${missing.join(', ')}`);
  }

  return { LOGIN_EMAIL: loginEmail, KEY_PATH: keyPath, PINCODE: pinCode };
}

function applyUserOverrides(env, userType) {
  const overrides = resolveUserOverrides(env, userType);
  if (!overrides) return env;
  // Явно подменяем LOGIN_EMAIL/KEY_PATH/PINCODE для выбранного пользователя.
  return { ...env, ...overrides };
}

export function resolveUserKey(env, { userType } = {}) {
  const normalized = normalizeUserType(userType ?? process.env[USER_TYPE_ENV_KEY]);
  if (normalized) return sanitizeUserKey(normalized);
  const email = getEnvValue(env, 'LOGIN_EMAIL') || getEnvValue(env, 'login_email');
  return sanitizeUserKey(email || 'common');
}

export function loadEnv(envPath = defaultEnvPath, { useCache = true, userType } = {}) {
  // allow overriding env path from process.env (e.g., multi-user runs)
  const override = process.env.AUTO_ENV_FILE;
  if (envPath === defaultEnvPath && override && fs.existsSync(override)) {
    envPath = override;
  }

  const resolvedUserType = normalizeUserType(userType ?? process.env[USER_TYPE_ENV_KEY]);
  const cacheKey = `${envPath}::${resolvedUserType || 'root'}`;
  if (useCache && cachedEnv && cachedEnvKey === cacheKey) return cachedEnv;

  if (!fs.existsSync(envPath)) {
    throw new Error(`Не найден файл env: ${envPath}`);
  }

  const content = fs.readFileSync(envPath, 'utf8');
  const env = parseEnvFile(content);
  const resolvedEnv = applyUserOverrides(env, resolvedUserType);
  if (useCache) {
    cachedEnv = resolvedEnv;
    cachedEnvKey = cacheKey;
  }
  return resolvedEnv;
}

export function requireEnv(keys, env = loadEnv()) {
  const missing = keys.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Отсутствуют обязательные переменные в env.txt: ${missing.join(', ')}`);
  }
  return env;
}

export function resolveFromRepo(...segments) {
  return path.join(repoRoot, ...segments);
}

