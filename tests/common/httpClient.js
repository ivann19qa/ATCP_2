import axios from 'axios';
import https from 'https';
import { loadEnv } from './env.js';

const env = loadEnv();

// Если env.USE_SSL === 'false', то rejectUnauthorized = false (игнорируем SSL)
const rejectUnauthorized = !(env.USE_SSL === 'false');

let httpsAgent = undefined;
if (!rejectUnauthorized) {
    // Создаем единственный экземпляр агента с настройкой SSL
    httpsAgent = new https.Agent({ rejectUnauthorized: false });
}

const AXIOS_DEFAULT_CONFIG = {
    httpsAgent: httpsAgent,
    // Разрешаем статусы 2xx, 3xx, 4xx
    validateStatus: (status) => status >= 200 && status < 500,
};

/**
 * Создает настроенный экземпляр Axios, используя общую конфигурацию (Singleton Agent).
 * @param {object} config - Конфигурация клиента (например, baseURL).
 * @returns {import('axios').AxiosInstance} Настроенный экземпляр Axios.
 */
export function createHttpClient({ baseURL, headers = {}, token = null }) {
  if (!baseURL) {
    throw new Error('Не указан baseURL для HTTP-клиента');
  }

  const instance = axios.create({
    baseURL,
    headers,
    ...AXIOS_DEFAULT_CONFIG, // Используем общие настройки, включая httpsAgent
  });

  // Перехватчик токена
  instance.interceptors.request.use((config) => {
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  });

  return instance;
}

/**
 * Проверяет успешность ответа (статус 2xx).
 * @param {import('axios').AxiosResponse} response - Ответ от Axios.
 * @param {string} message - Сообщение об ошибке, если ответ неуспешный.
 * @returns {import('axios').AxiosResponse} Успешный ответ.
 */
export function ensureSuccess(response, message = 'Неуспешный ответ сервера') {
  if (response.status >= 200 && response.status < 300) {
    return response;
  }
  const error = new Error(`${message}: ${response.status} ${response.statusText}`);
  error.response = response;
  throw error;
}