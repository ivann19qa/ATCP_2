import path from 'path';
import fs from 'fs';
import { loadEnv, requireEnv, resolveFromRepo, resolveUserKey } from './env.js';

const DEFAULT_PORT = '8646';
const PUBLIC_API_DEFAULT_PORT = '8645';
const LEGACY_AUTH_ARTIFACT = resolveFromRepo('artifacts', 'auth', 'session.json');

function trimTrailingSlash(value) {
  return String(value || '').replace(/\/$/, '');
}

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

export function normalizeServerUrl(rawUrl, port = DEFAULT_PORT, options = {}) {
  if (!rawUrl) {
    throw new Error('Не задан адрес сервера в env.txt (AUTH_SERVER)');
  }

  const trimmed = trimTrailingSlash(rawUrl);
  const forcePort = options?.forcePort === true;
  if (!forcePort && /:\d+$/.test(trimmed)) {
    return trimmed;
  }
  if (!forcePort) {
    return `${trimmed}:${port}`;
  }

  try {
    const parsed = new URL(trimmed);
    parsed.port = String(port);
    return trimTrailingSlash(parsed.toString());
  } catch {
    const withoutPort = trimmed.replace(/:\d+$/, '');
    return `${withoutPort}:${port}`;
  }
}

function safeNormalizeServerUrl(rawUrl, port = DEFAULT_PORT, options = {}) {
  return normalizeServerUrl(rawUrl, port, options);
}

function resolveSwaggerSourceConfig(swaggerSource = 'front') {
  const normalizedSource = String(swaggerSource || 'front').trim().toLowerCase();
  if (normalizedSource === 'public') {
    return {
      serverEnvKey: 'PUBLIC_API_SERVER',
      fallbackServerEnvKey: 'AUTH_SERVER',
      defaultPort: PUBLIC_API_DEFAULT_PORT,
      forceDefaultPort: true,
      swaggerUiUrlKey: 'PUBLIC_API_SWAGGER_UI_URL',
      swaggerUiPathKey: 'PUBLIC_API_SWAGGER_UI_PATH',
      swaggerJsonUrlKey: 'PUBLIC_API_SWAGGER_JSON_URL',
      swaggerJsonPathKey: 'PUBLIC_API_SWAGGER_JSON_PATH',
    };
  }

  return {
    serverEnvKey: 'AUTH_SERVER',
    fallbackServerEnvKey: null,
    defaultPort: DEFAULT_PORT,
    forceDefaultPort: false,
    swaggerUiUrlKey: 'SWAGGER_UI_URL',
    swaggerUiPathKey: 'SWAGGER_UI_PATH',
    swaggerJsonUrlKey: 'SWAGGER_JSON_URL',
    swaggerJsonPathKey: 'SWAGGER_JSON_PATH',
  };
}

function resolveServerUrlFromEnv(env, config = {}) {
  if (env?.[config.serverEnvKey]) {
    return safeNormalizeServerUrl(env[config.serverEnvKey], config.defaultPort);
  }
  if (config.fallbackServerEnvKey && env?.[config.fallbackServerEnvKey]) {
    return safeNormalizeServerUrl(env[config.fallbackServerEnvKey], config.defaultPort, {
      forcePort: config.forceDefaultPort === true,
    });
  }

  const envKeyLabel =
    config.fallbackServerEnvKey && config.fallbackServerEnvKey !== config.serverEnvKey
      ? `${config.serverEnvKey} или ${config.fallbackServerEnvKey}`
      : config.serverEnvKey;
  throw new Error(`Не найден адрес сервера в env.txt (${envKeyLabel})`);
}

export function getAuthBaseUrl(env = loadEnv()) {
  if (env.AUTH_BASE) return trimTrailingSlash(env.AUTH_BASE);
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/Auth`;
}

export function getAmlBaseUrl(env = loadEnv()) {
  if (env.AML_BASE) return trimTrailingSlash(env.AML_BASE);
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/Aml`;
}

export function getAddressBaseUrl(env = loadEnv()) {
  if (env.ADDRESS_BASE) return trimTrailingSlash(env.ADDRESS_BASE);
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/Address`;
}

export function getPortfolioBaseUrl(env = loadEnv()) {
  if (env.PORTFOLIO_BASE) return trimTrailingSlash(env.PORTFOLIO_BASE);
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/Portfolio`;
}

export function getBaseUrlForDomain(domain, env = loadEnv()) {
  const key = `${String(domain).toUpperCase()}_BASE`;
  if (env[key]) return trimTrailingSlash(env[key]);
  const normalized = safeNormalizeServerUrl(env.AUTH_SERVER);
  return `${normalized}/${domain}`;
}

function joinServerUrl(normalizedServerUrl, suffix) {
  const normalizedSuffix = String(suffix || '').trim() || '/';
  return `${normalizedServerUrl}${normalizedSuffix.startsWith('/') ? normalizedSuffix : `/${normalizedSuffix}`}`;
}

export function getSwaggerUiUrl(env = loadEnv(), options = {}) {
  const config = resolveSwaggerSourceConfig(options?.swaggerSource);
  if (env[config.swaggerUiUrlKey]) {
    return trimTrailingSlash(env[config.swaggerUiUrlKey]);
  }

  const normalized = resolveServerUrlFromEnv(env, config);
  return joinServerUrl(normalized, env[config.swaggerUiPathKey] || '/index.html');
}

export function getSwaggerJsonUrl(env = loadEnv(), options = {}) {
  const config = resolveSwaggerSourceConfig(options?.swaggerSource);
  if (env[config.swaggerJsonUrlKey]) {
    return trimTrailingSlash(env[config.swaggerJsonUrlKey]);
  }

  const normalized = resolveServerUrlFromEnv(env, config);
  return joinServerUrl(normalized, env[config.swaggerJsonPathKey] || '/swagger/v1/swagger.json');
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
  const keyFile = repoFiles.find(name => name.toLowerCase().endsWith('.key'));
  if (keyFile) return resolveFromRepo(keyFile);

  throw new Error(
    `Не удалось найти ключ. Проверьте значение KEY_PATH (${keyPathFromEnv}) и наличие .key файла в корне репозитория.`
  );
}

export function getEnvWithAuthSettings() {
  const env = requireEnv(['AUTH_SERVER', 'LOGIN_EMAIL', 'PINCODE', 'KEY_PATH'], loadEnv());
  env.KEY_PATH_RESOLVED = resolveKeyPath(env.KEY_PATH);
  return env;
}
