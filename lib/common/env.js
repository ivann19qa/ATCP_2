import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const repoRoot = path.resolve(__dirname, '..', '..');
export const defaultEnvPath = path.join(repoRoot, 'env.txt');

let cachedEnv = null;

function parseEnvFile(content) {
  const env = {};
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separatorIndex = line.indexOf('=');
    if (separatorIndex === -1) continue;
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    if (key) env[key] = value;
  }

  return env;
}

export function loadEnv(envPath = defaultEnvPath, { useCache = true } = {}) {
  // allow overriding env path from process.env (e.g., multi-user runs)
  const override = process.env.AUTO_ENV_FILE;
  if (envPath === defaultEnvPath && override && fs.existsSync(override)) {
    envPath = override;
  }
  if (useCache && cachedEnv) return cachedEnv;

  if (!fs.existsSync(envPath)) {
    throw new Error(`Не найден файл env: ${envPath}`);
  }

  const content = fs.readFileSync(envPath, 'utf8');
  const env = parseEnvFile(content);
  if (useCache) cachedEnv = env;
  return env;
}

export function requireEnv(keys, env = loadEnv()) {
  const missing = keys.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Отсутствуют обязательные переменные в env.txt: ${missing.join(', ')}`);
  }
  return env;
}

export function resolveFromRepo(...segments) {
  return path.join(repoRoot, ...segments);
}

