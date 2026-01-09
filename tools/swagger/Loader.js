import https from 'https';
import { loadEnv } from '../../lib/common/env.js';

function extractEndpoints(swagger) {
  const map = {};

  for (const [path, methods] of Object.entries(swagger.paths || {})) {
    const parts = path.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const controller = parts[0];
      const action = parts[1];

      map[controller] ??= [];
      map[controller].push(action);
    }
  }

  return map;
}

export async function loadSwagger() {
  const env = loadEnv(undefined, { useCache: true });

  const swaggerUrl = env.SWAGGER_URL;
  const authServerUrl = env.AUTH_SERVER1 || env.AUTH_SERVER;

  if (!swaggerUrl && !authServerUrl) {
    throw new Error(
      'Не найдены переменные окружения!\n' +
      'Нужно установить SWAGGER_URL, AUTH_SERVER1 или AUTH_SERVER в .env файле\n' +
      'Пример: SWAGGER_URL=https://your-server.com/swagger/v1/swagger.json '
    );
  }

  const url =
    swaggerUrl ||
    authServerUrl.replace(/\/index\.html$/, '') + '/swagger/v1/swagger.json';

  console.log(`[Swagger] Loading: ${url}`);
  console.log(`[Swagger] Проверьте доступность сервера и переменные окружения`);

  return new Promise((resolve, reject) => {
    const agent = new https.Agent({
      rejectUnauthorized: false,
      servername: new URL(url).hostname
    });

    https
      .get(url, { agent }, (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            console.log(
              `[Swagger] Loaded: ${Object.keys(json.paths || {}).length} paths`
            );

            resolve({
              raw: json,
              endpoints: extractEndpoints(json)
            });
          } catch (err) {
            reject(
              new Error(
                `Failed to parse JSON: ${err.message}\n` +
                `Проверьте, что URL возвращает валидный JSON`
              )
            );
          }
        });
      })
      .on('error', (err) => {
        reject(
          new Error(
            `Failed to connect to server: ${err.message}\n` +
            `URL: ${url}\n` +
            `1. Проверьте подключение к сети\n` +
            `2. Проверьте доступность сервера\n` +
            `3. Проверьте переменные окружения SWAGGER_URL, AUTH_SERVER1 или AUTH_SERVER`
          )
        );
      });
  });
}