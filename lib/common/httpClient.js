import axios from 'axios';
import https from 'https';

// Creates axios client with sane defaults and optional 401 auto-refresh.
export function createHttpClient({ baseURL, headers = {}, onUnauthorized, retries = 1, retryDelayMs = 300 } = {}) {
  if (!baseURL) {
    throw new Error('Не указан baseURL для HTTP-клиента');
  }

  const defaultHeaders = {
    'Content-Type': 'application/json-patch+json',
    accept: 'application/json, text/plain',
  };

  const client = axios.create({
    baseURL,
    headers: { ...defaultHeaders, ...headers },
    httpsAgent: new https.Agent({ rejectUnauthorized: false }),
    validateStatus: (status) => status >= 200 && status < 500,
  });

  // Basic timing metadata for diagnostics
  client.interceptors.request.use((config) => {
    config.metadata = { start: Date.now() };
    return config;
  });
  client.interceptors.response.use(async (response) => {
    if (response?.config?.metadata) {
      response.durationMs = Date.now() - response.config.metadata.start;
    }
    if (typeof onUnauthorized === 'function' && response?.status === 401) {
      const cfg = response.config || {};
      if (!cfg._retry401) {
        try {
          const newToken = await onUnauthorized();
          if (newToken) {
            client.defaults.headers.common = client.defaults.headers.common || {};
            client.defaults.headers.common.Authorization = `Bearer ${newToken}`;
            client.defaults.headers.common.Token = newToken;
            client.defaults.headers.common['X-Auth-Token'] = newToken;
            cfg.headers = { ...(cfg.headers || {}), Authorization: `Bearer ${newToken}`, Token: newToken, 'X-Auth-Token': newToken };
            cfg._retry401 = true;
            return client.request(cfg);
          }
        } catch (_) {}
      }
    }
    return response;
  });

  // Optional auto re-auth on 401
  client.interceptors.response.use(
    (r) => r,
    async (err) => {
      const resp = err?.response;
      const cfg = err?.config || {};

      // Retry on transient network/SSL errors
      const isNetwork = !resp;
      const isSsl = typeof err?.message === 'string' && /SSL|ssl3_get_record|ECONNRESET|ETIMEOUT/i.test(err.message);
      if ((isNetwork || isSsl) && !cfg._retryNet && retries > 0) {
        cfg._retryNet = 1;
        await new Promise((r) => setTimeout(r, retryDelayMs));
        return client.request(cfg);
      }

      // Auto re-auth on 401 if handler provided
      if (typeof onUnauthorized === 'function' && resp && resp.status === 401 && !cfg._retry401) {
        try {
          const newToken = await onUnauthorized();
          if (newToken) {
            client.defaults.headers.common = client.defaults.headers.common || {};
            client.defaults.headers.common.Authorization = `Bearer ${newToken}`;
            client.defaults.headers.common.Token = newToken;
            client.defaults.headers.common['X-Auth-Token'] = newToken;
            cfg.headers = { ...(cfg.headers || {}), Authorization: `Bearer ${newToken}`, Token: newToken, 'X-Auth-Token': newToken };
            cfg._retry401 = true;
            return client.request(cfg);
          }
        } catch (_) {}
      }
      return Promise.reject(err);
    }
  );

  return client;
}

export function ensureSuccess(response, message = 'Ожидался успешный HTTP-ответ') {
  if (response.status >= 200 && response.status < 300) {
    return response;
  }
  const error = new Error(`${message}: ${response.status} ${response.statusText}`);
  error.response = response;
  throw error;
}
