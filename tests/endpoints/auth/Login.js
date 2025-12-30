import { createAuthContext } from '../../../lib/domains/auth/client.js';
import { ensureSuccess } from '../../../lib/common/httpClient.js';

export const meta = {
  id: 'Login',
  name: 'Auth/Login',
  domain: 'auth',
  method: 'POST',
  path: '/Login',
};

export default async function execute(options = {}) {
  const { client, sessionToken, env } = await createAuthContext(options);
  const payload = { Token: sessionToken, ...(options.body || {}) };
  const response = await client.post(meta.path, payload);
  ensureSuccess(response, 'Запрос Auth/Login завершился ошибкой');
  return { request: payload, status: response.status, data: response.data };
}
