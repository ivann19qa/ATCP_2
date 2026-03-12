import path from 'path';
import { loadEnv, resolveFromRepo, resolveUserKey } from '../../common/env.js';
import { createHttpClient } from '../../common/httpClient.js';
import { authenticate, getSessionToken } from '../../common/auth.js';
import { getBaseUrlForDomain } from '../../common/api.js';
import { writeJson, readJson } from '../../common/files.js';

function resolveAuthArtifactsDir() {
  const env = loadEnv(undefined, { useCache: true });
  const userKey = resolveUserKey(env, {});
  if (!userKey || userKey === 'common') return resolveFromRepo('artifacts', 'auth');
  return resolveFromRepo('artifacts', 'auth', userKey);
}

export async function createAuthContext({ forceLogin = false, sessionToken: providedSessionToken } = {}) {
  const env = loadEnv();
  let sessionToken = providedSessionToken || (forceLogin ? null : getSessionToken({}));

  if (!sessionToken) {
    const session = await authenticate({ forceRefresh: forceLogin });
    sessionToken = session.sessionToken ?? session.authToken;
    if (!sessionToken) {
      throw new Error('Не удалось получить токен сессии для Auth.');
    }
  }

  const client = createHttpClient({
    baseURL: getBaseUrlForDomain('Auth'),
    headers: {
      'Content-Type': 'application/json',
      accept: 'application/json',
      Authorization: `Bearer ${sessionToken}`,
      Token: sessionToken,
      'X-Auth-Token': sessionToken,
    },
    onUnauthorized: async () => {
      const session = await authenticate({ forceRefresh: true });
      return session.sessionToken ?? session.authToken;
    },
  });

  return { env, client, sessionToken };
}

export function getArtifactPath(fileName) { return path.join(resolveAuthArtifactsDir(), fileName); }
export function saveArtifact(fileName, data) { const p = getArtifactPath(fileName); writeJson(p, data); return p; }
export function readArtifact(fileName) { return readJson(getArtifactPath(fileName)); }

