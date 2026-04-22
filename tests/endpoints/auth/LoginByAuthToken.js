import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'LoginByAuthToken',
  name: 'Auth/Login (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/Login',
};

export default async function execute(options = {}) {
  const body = options.body || options;
  const token = body.Token;
  if (!token) {
    throw new Error('Р”Р»СЏ Auth/Login С‚СЂРµР±СѓРµС‚СЃСЏ Token РІ request.body.');
  }

  const payload = { ...body, Token: token };
  // Комментарий: выполняем Auth/Login тем же helper, что и остальные шаги auth-flow.
  return executeAuthFlowRequest(meta, { ...options, body: payload });
}
