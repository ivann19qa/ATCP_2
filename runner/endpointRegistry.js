import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { resolveFromRepo } from '../lib/common/env.js';

const ROOT = resolveFromRepo('tests', 'endpoints');

const endpointRegistryMap = new Map();
let isLoaded = false;

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(full);
    else if (e.isFile() && e.name.endsWith('.js')) yield full;
  }
}

export function registerEndpoint(endpoint) {
  if (!endpoint || !endpoint.id) {
    console.error('[EndpointRegistry] Попытка зарегистрировать endpoint без ID', endpoint);
    return;
  }
  const key = endpoint.id;
  if (endpointRegistryMap.has(key)) {
    console.warn(`[EndpointRegistry] Переопределение endpoint: ${key}`);
  }
  endpointRegistryMap.set(key, endpoint);
}

export async function loadEndpoints() {
  if (isLoaded) return endpointRegistryMap;

  console.log(`[EndpointRegistry] Загрузка endpoint-ов из: ${ROOT}`);
  for (const file of walk(ROOT)) {
    const mod = await import(pathToFileURL(file));
    const id = mod.meta?.id || path.basename(file, '.js');
    const domain = path.basename(path.dirname(file));
    const name = mod.meta?.name || `${domain}/${id}`;

    // Прямой вызов execute, payload передаётся напрямую
    const execute = async (payload, context = {}) => {
      return await mod.default(payload, context);
    };

    registerEndpoint({ id, domain, name, file, execute, meta: mod.meta || {} });
  }

  isLoaded = true;
  console.log(`[EndpointRegistry] Зарегистрировано ${endpointRegistryMap.size} endpoint-ов`);
  return endpointRegistryMap;
}

export async function getEndpointById(id) {
  const reg = await loadEndpoints();
  return reg.get(id) || null;
}

export function getRegistrySize() {
  return endpointRegistryMap.size;
}
