import path from 'path';
import fs from 'fs';
import { loadEnv, requireEnv, resolveFromRepo, resolveUserKey } from './env.js';

const DEFAULT_PORT = '8646';
const LEGACY_AUTH_ARTIFACT = resolveFromRepo('artifacts', 'auth', 'session.json');

function isRootUserType(userType) {
  const raw = String(userType ?? process.env.AUTO_USER_TYPE ?? '').trim().toLowerCase();
  return !raw || raw === 'root' || raw === 'common' || raw === 'default';
}

function resolveAuthArtifactsDir({ userKey, userType } = {}) {
  const env = loadEnv(undefined, { useCache: true, userType });
  const resolvedKey = userKey || resolveUserKey(env, { userType });
  if (!resolvedKey || resolvedKey === 'common') {
    return resolveFromRepo('artifacts', 'auth');
  }
  return resolveFromRepo('artifacts', 'auth', resolvedKey);
}

export function normalizeServerUrl(rawUrl, port = DEFAULT_PORT) {
  if (!rawUrl) {
    throw new Error('Не задан адрес сервера в env.txt (AUTH_SERVER)');
  }
  const trimmed = rawUrl.replace(/\/$/, '');
  if (/:\d+$/.test(trimmed)) return trimmed;
  return `${trimmed}:${port}`;
}

function safeNormalizeServerUrl(rawUrl, port = DEFAULT_PORT) {
  if (!rawUrl) throw new Error('Не найден AUTH_SERVER в env.txt');
  const trimmed = String(rawUrl).replace(/\/$/, '');
  // Если порт уже указан — возвращаем как есть
  if (/:\d+$/.test(trimmed)) return trimmed;
  // Если это http/https без порта — добавляем дефолтный
  if (/^https?:\/\//i.test(trimmed)) return `${trimmed}:${port}`;
  // Иначе считаем это hostname и добавляем порт
  return `${trimmed}:${port}`;
}

export function getAuthBaseUrl(env = loadEnv()) {
  if (env.AUTH_BASE) return env.AUTH_BASE.replace(/\/$/, '');
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/Auth`;
}

export function getAmlBaseUrl(env = loadEnv()) {
  if (env.AML_BASE) return env.AML_BASE.replace(/\/$/, '');
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/Aml`;
}

export function getAddressBaseUrl(env = loadEnv()) {
  if (env.ADDRESS_BASE) return env.ADDRESS_BASE.replace(/\/$/, '');
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/Address`;
}

export function getPortfolioBaseUrl(env = loadEnv()) {
  if (env.PORTFOLIO_BASE) return env.PORTFOLIO_BASE.replace(/\/$/, '');
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/Portfolio`;
}

export function getBaseUrlForDomain(domain, env = loadEnv()) {
  const key = `${String(domain).toUpperCase()}_BASE`;
  if (env[key]) return env[key].replace(/\/$/, '');
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/${domain}`;
}

export function getSessionArtifactPath({ userKey, userType } = {}) {
  const dir = resolveAuthArtifactsDir({ userKey, userType });
  return path.join(dir, 'session.json');
}

export function loadStoredSession() {
  const primary = getSessionArtifactPath({});
  if (fs.existsSync(primary)) {
    try {
      const raw = fs.readFileSync(primary, 'utf8');
      return JSON.parse(raw);
    } catch (error) {
      console.warn('Не удалось прочитать session.json, будет выполнен повторный логин:', error.message);
      return null;
    }
  }
  // Фоллбек на legacy-файл только для root/по умолчанию.
  if (!isRootUserType()) return null;
  if (!fs.existsSync(LEGACY_AUTH_ARTIFACT)) return null;
  try {
    const raw = fs.readFileSync(LEGACY_AUTH_ARTIFACT, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    console.warn('Не удалось прочитать session.json, будет выполнен повторный логин:', error.message);
    return null;
  }
}

export function saveSession(data) {
  const dir = path.dirname(getSessionArtifactPath({}));
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(getSessionArtifactPath({}), JSON.stringify(data, null, 2), 'utf8');
}

export function resolveKeyPath(keyPathFromEnv) {
  if (!keyPathFromEnv) {
    throw new Error('Не указан KEY_PATH в env.txt');
  }

  const normalized = keyPathFromEnv.replace(/\\\\/g, '/');
  if (fs.existsSync(normalized)) return normalized;

  const fileName = path.basename(normalized);
  const candidate = resolveFromRepo(fileName);
  if (fs.existsSync(candidate)) return candidate;

  const repoFiles = fs.readdirSync(resolveFromRepo('.'));
  const keyFile = repoFiles.find((name) => name.toLowerCase().endsWith('.key'));
  if (keyFile) return resolveFromRepo(keyFile);

  throw new Error(`Не удалось найти ключ. Проверьте значение KEY_PATH (${keyPathFromEnv}) и наличие файла с расширением .key в корне репозитория.`);
}

export function getEnvWithAuthSettings() {
  const env = requireEnv(['AUTH_SERVER', 'LOGIN_EMAIL', 'PINCODE', 'KEY_PATH'], loadEnv());
  env.KEY_PATH_RESOLVED = resolveKeyPath(env.KEY_PATH);
  return env;
}

