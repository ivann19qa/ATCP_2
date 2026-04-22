import fs from 'fs';
import FormData from 'form-data';
import { getBaseUrlForDomain } from '../../../lib/common/api.js';
import { createHttpClient, ensureSuccess } from '../../common/httpClient.js';
import { getEnvWithAuthSettings, resolveKeyPath } from '../../common/api.js';

export const meta = {
  id: 'CreateAuthToken',
  name: 'Auth/CreateAuthToken',
  domain: 'auth',
  method: 'POST',
  path: '/CreateAuthToken',
};

function extractToken(payload) {
  if (payload === null || payload === undefined) return null;

  if (Buffer.isBuffer(payload)) {
    return extractToken(payload.toString('utf8'));
  }

  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed) return null;
    try {
      return extractToken(JSON.parse(trimmed));
    } catch {
      return trimmed;
    }
  }

  if (Array.isArray(payload)) {
    for (const item of payload) {
      const token = extractToken(item);
      if (token) return token;
    }
    return null;
  }

  if (typeof payload === 'object') {
    const direct =
      payload.Token ??
      payload.token ??
      payload.AuthToken ??
      payload.authToken ??
      payload.SessionToken ??
      payload.sessionToken ??
      null;
    if (direct) return String(direct);

    for (const key of ['data', 'Data', 'result', 'Result', 'response', 'Response']) {
      if (payload[key] !== undefined) {
        const token = extractToken(payload[key]);
        if (token) return token;
      }
    }
  }

  return null;
}

export default async function execute(options = {}) {
  const env = getEnvWithAuthSettings();
  const body = options.body || {};
  const email = body.Email || env.LOGIN_EMAIL;
  const pinCode = body.PinCode || env.PINCODE;
  const keyPath = resolveKeyPath(body.FilePath || body.KeyPath || body.File || env.KEY_PATH);

  if (!email || !pinCode || !keyPath) {
    throw new Error('Email, PinCode и путь к key-файлу обязательны для Auth/CreateAuthToken.');
  }

  const form = new FormData();
  form.append('Email', email);
  form.append('File', fs.createReadStream(keyPath));
  form.append('PinCode', pinCode);

  const client = createHttpClient({ baseURL: getBaseUrlForDomain('Auth', env) });
  const response = await client.post(meta.path, form, {
    headers: {
      accept: 'text/plain, application/json, text/json',
      ...form.getHeaders(),
    },
    responseType: 'text',
  });

  ensureSuccess(response, 'Запрос Auth/CreateAuthToken завершился ошибкой');

  // Комментарий: backend может вернуть как plain text token, так и JSON-объект с токеном.
  const token = extractToken(response.data);
  if (!token) {
    throw new Error('CreateAuthToken не вернул токен авторизации.');
  }

  return {
    request: {
      Email: email,
      FilePath: keyPath,
      PinCode: pinCode,
    },
    status: response.status,
    data: response.data,
    Token: token,
  };
}
