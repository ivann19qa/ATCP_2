import { getBaseUrlForDomain } from '../../lib/common/api.js';
import { createHttpClient, ensureSuccess } from './httpClient.js';

function extractToken(payload) {
  if (!payload || typeof payload !== 'object') return null;
  return payload.Token ?? payload.token ?? payload.SessionToken ?? payload.sessionToken ?? null;
}

function buildTokenMeta(responsePayload, requestPayload) {
  const responseToken = extractToken(responsePayload);
  const requestToken = extractToken(requestPayload);
  const effectiveToken = responseToken || requestToken || null;
  const tokenSource = responseToken ? 'response' : (requestToken ? 'request' : 'none');

  return {
    responseToken,
    effectiveToken,
    tokenSource,
  };
}

export async function executeAuthFlowRequest(meta, options = {}) {
  const payload = { ...(options.body || options) };

  const client = createHttpClient({
    baseURL: getBaseUrlForDomain('Auth'),
    headers: {
      'Content-Type': 'application/json',
      accept: 'application/json',
    },
  });

  const response = await client.post(meta.path, payload);
  ensureSuccess(response, `Р—Р°РїСЂРѕСЃ ${meta.name} Р·Р°РІРµСЂС€РёР»СЃСЏ РѕС€РёР±РєРѕР№`);
  const tokenMeta = buildTokenMeta(response.data, payload);
  const responseData =
    response.data && typeof response.data === 'object' && !Array.isArray(response.data)
      ? response.data
      : {};

  return {
    request: payload,
    ...responseData,
    status: response.status,
    data: response.data,
    // Комментарий: сохраняем источник токена, чтобы сценарии не маскировали ложный handoff.
    ResponseToken: tokenMeta.responseToken,
    EffectiveToken: tokenMeta.effectiveToken,
    TokenSource: tokenMeta.tokenSource,
    Token: tokenMeta.effectiveToken,
  };
}
