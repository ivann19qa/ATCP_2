import fs from 'fs';
import FormData from 'form-data';
import { createHttpClient } from './httpClient.js';
import { getAuthBaseUrl, getEnvWithAuthSettings, loadStoredSession, saveSession } from './api.js';
import { resolveFromRepo, loadEnv } from './env.js';
import { writeText } from './files.js';

const AUTH_TOKEN_FILE = resolveFromRepo('artifacts', 'auth', 'auth_token.txt');

async function requestAuthToken(client, env) {
  // По спецификации BHFrontApi.json: POST /Auth/CreateAuthToken (multipart/form-data)
  const fd = new FormData();
  fd.append('Email', env.LOGIN_EMAIL);
  fd.append('File', fs.createReadStream(env.KEY_PATH_RESOLVED));
  fd.append('PinCode', String(env.PINCODE ?? ''));

  const paths = ['/CreateAuthToken', '/createAuthToken'];
  let lastError = null;
  for (const p of paths) {
    try {
      const response = await client.post(p, fd, { headers: fd.getHeaders(), maxBodyLength: Infinity, maxContentLength: Infinity });
      if (response.status >= 200 && response.status < 300) {
        // В разных реализациях ответ может быть как LoginResponse, так и просто Token
        const token = response.data?.Token || response.data?.token || response.data;
        if (!token) throw new Error('Не удалось извлечь AuthToken из ответа');
        writeText(AUTH_TOKEN_FILE, String(token));
        return token;
      }
      lastError = new Error(`Auth token request failed ${response.status} at ${client.defaults.baseURL}${p}`);
    } catch (e) {
      lastError = e;
    }
  }
  const tried = paths.map((p) => client.defaults.baseURL + p).join(', ');
  throw new Error(`Не удалось получить AuthToken. Пробовали: ${tried}. Последняя ошибка: ${lastError?.message}`);
}

async function performLogin(client, authToken) {
  const bodies = [{ Token: authToken }, { token: authToken }];
  const paths = ['/Login', '/login'];
  let lastErr = null;
  for (const p of paths) {
    for (const body of bodies) {
      try {
        const response = await client.post(p, body);
        if (response.status >= 200 && response.status < 300) {
          // В некоторых окружениях логин может быть не обязателен; токен работает как сессия
          return { response };
        }
        lastErr = new Error(`Login failed ${response.status} at ${client.defaults.baseURL}${p}`);
      } catch (e) {
        lastErr = e;
      }
    }
  }
  const tried = paths.map((p) => client.defaults.baseURL + p).join(', ');
  throw new Error(`Не удалось выполнить вход /Login. Пробовали: ${tried}. Последняя ошибка: ${lastErr?.message}`);
}

export async function authenticate({ forceRefresh = false } = {}) {
  const envVars = loadEnv();
  if (envVars.SESSION_TOKEN) {
    const session = {
      sessionToken: envVars.SESSION_TOKEN,
      authToken: envVars.SESSION_TOKEN,
      status: 200,
      createdAt: new Date().toISOString(),
      loginResponse: { Status: 'UsingProvidedSessionToken' },
    };
    saveSession(session);
    return session;
  }
  const env = getEnvWithAuthSettings();

  if (!forceRefresh) {
    const stored = loadStoredSession();
    if (stored?.sessionToken) return stored;
  }

  const client = createHttpClient({ baseURL: getAuthBaseUrl(env) });
  const authToken = await requestAuthToken(client, env);
  const { response } = await performLogin(client, authToken);
  const session = {
    authToken,
    sessionToken: authToken, // Во многих системах токен авторизации = токен сессии
    loginResponse: response?.data,
    status: response?.status,
    createdAt: new Date().toISOString(),
  };

  saveSession(session);
  return session;
}

export function getSessionToken({ forceRefresh = false } = {}) {
  if (forceRefresh) return null;
  const envVars = loadEnv(undefined, { useCache: true });
  if (envVars.SESSION_TOKEN) return envVars.SESSION_TOKEN;
  const stored = loadStoredSession();
  return stored?.sessionToken ?? null;
}

export function getAuthTokenFromFile() {
  if (!fs.existsSync(AUTH_TOKEN_FILE)) return null;
  return fs.readFileSync(AUTH_TOKEN_FILE, 'utf8').trim();
}

