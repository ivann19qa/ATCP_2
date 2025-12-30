import { authenticate } from '../lib/common/auth.js';

/**
 * Выполняет логин и возвращает sessionToken
 * Используется runner'ом сценариев
 */
export async function runnerLogin({ forceRefresh = false } = {}) {
  const session = await authenticate({ forceRefresh });

  if (!session) {
    throw new Error('[RUNNER][LOGIN] authenticate() вернул пустой результат');
  }

  if (!session.sessionToken) {
    throw new Error('[RUNNER][LOGIN] sessionToken не получен');
  }

  return {
    sessionToken: session.sessionToken,
    authToken: session.authToken,
    loginResponse: session.loginResponse,
    createdAt: session.createdAt,
  };
}
