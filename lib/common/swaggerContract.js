import { loadEnv } from './env.js';
import { getSwaggerJsonUrl } from './api.js';
import { createHttpClient, ensureSuccess } from './httpClient.js';

const BODY_CONTENT_TYPES = [
  'application/json',
  'application/json-patch+json',
  'application/*+json',
  'text/json',
  'text/plain',
  'application/x-www-form-urlencoded',
  'multipart/form-data',
];

const SWAGGER_CACHE_TTL_MS = 5 * 60 * 1000;
const swaggerCache = new Map();
const pendingSwaggerPromises = new Map();

async function fetchSwagger(swaggerUrl) {
  const client = createHttpClient({
    baseURL: swaggerUrl,
    headers: { accept: 'application/json' },
    retries: 1,
    retryDelayMs: 400,
  });

  const response = await client.get('', {
    headers: { accept: 'application/json' },
  });

  ensureSuccess(response, `Не удалось загрузить Swagger contract из ${swaggerUrl}`);

  if (!response?.data || typeof response.data !== 'object' || typeof response.data.paths !== 'object') {
    throw new Error(`Получен некорректный Swagger contract из ${swaggerUrl}`);
  }

  return response.data;
}

async function loadSwagger(options = {}) {
  const env = loadEnv(undefined, { useCache: true });
  const swaggerUrl = getSwaggerJsonUrl(env, { swaggerSource: options?.swaggerSource || 'front' });
  const now = Date.now();
  const cachedEntry = swaggerCache.get(swaggerUrl);

  if (cachedEntry && cachedEntry.expiresAt > now) {
    return { swagger: cachedEntry.swagger, sourceUrl: swaggerUrl };
  }
  if (pendingSwaggerPromises.has(swaggerUrl)) {
    return pendingSwaggerPromises.get(swaggerUrl);
  }

  // Комментарий: кэшируем отдельно по URL, чтобы FrontApi и PublicApi не перетирали контракты друг друга.
  const pendingPromise = (async () => {
    const swagger = await fetchSwagger(swaggerUrl);
    swaggerCache.set(swaggerUrl, {
      swagger,
      expiresAt: Date.now() + SWAGGER_CACHE_TTL_MS,
    });
    return { swagger, sourceUrl: swaggerUrl };
  })().finally(() => {
    pendingSwaggerPromises.delete(swaggerUrl);
  });

  pendingSwaggerPromises.set(swaggerUrl, pendingPromise);
  return pendingPromise;
}

export function normalizeSwaggerApiPath(apiPath) {
  const raw = String(apiPath || '').trim();
  if (!raw) return '';

  let normalized = raw.replace(/^[a-z]+:\/\/[^/]+/i, '');
  normalized = normalized.replace(/^\/api\/v1(?=\/)/i, '');
  if (!normalized.startsWith('/')) normalized = `/${normalized}`;
  return normalized;
}

function resolveRef(ref, swagger, seen = new Set()) {
  if (!ref || typeof ref !== 'string' || !ref.startsWith('#/')) return null;
  if (seen.has(ref)) return null;
  seen.add(ref);

  let current = swagger;
  for (const segment of ref.slice(2).split('/')) {
    const key = decodeURIComponent(segment);
    current = current?.[key];
    if (!current) return null;
  }

  if (current?.$ref) {
    return resolveRef(current.$ref, swagger, seen) || current;
  }
  return current;
}

function mergeSchemas(base = {}, extra = {}) {
  const merged = { ...base, ...extra };
  const baseProperties = base.properties && typeof base.properties === 'object' ? base.properties : {};
  const extraProperties = extra.properties && typeof extra.properties === 'object' ? extra.properties : {};
  merged.properties = { ...baseProperties, ...extraProperties };

  const baseRequired = Array.isArray(base.required) ? base.required : [];
  const extraRequired = Array.isArray(extra.required) ? extra.required : [];
  merged.required = Array.from(new Set([...baseRequired, ...extraRequired]));
  return merged;
}

function dereferenceSchema(schema, swagger, seen = new Set()) {
  if (!schema || typeof schema !== 'object') return null;

  if (schema.$ref) {
    const resolved = resolveRef(schema.$ref, swagger, seen);
    if (!resolved || resolved === schema) return schema;
    return dereferenceSchema(resolved, swagger, seen) || resolved;
  }

  if (Array.isArray(schema.allOf) && schema.allOf.length > 0) {
    let merged = {};
    for (const item of schema.allOf) {
      merged = mergeSchemas(merged, dereferenceSchema(item, swagger, new Set(seen)) || item);
    }
    const { allOf, ...rest } = schema;
    return mergeSchemas(merged, rest);
  }

  return schema;
}

function resolveParameter(parameter, swagger) {
  if (!parameter || typeof parameter !== 'object') return null;
  if (!parameter.$ref) return parameter;
  return resolveRef(parameter.$ref, swagger) || parameter;
}

function getRequestBodySchema(operation, swagger) {
  const content = operation?.requestBody?.content;
  if (!content || typeof content !== 'object') return null;

  for (const contentType of BODY_CONTENT_TYPES) {
    const schema = content?.[contentType]?.schema;
    if (schema) return dereferenceSchema(schema, swagger);
  }

  for (const value of Object.values(content)) {
    if (value?.schema) return dereferenceSchema(value.schema, swagger);
  }

  return null;
}

function buildParametersSchema(operation, swagger) {
  const parameters = Array.isArray(operation?.parameters) ? operation.parameters : [];
  if (!parameters.length) return null;

  const schema = { type: 'object', properties: {}, required: [] };
  for (const rawParameter of parameters) {
    const parameter = resolveParameter(rawParameter, swagger);
    const name = parameter?.name;
    if (!name) continue;

    schema.properties[name] = dereferenceSchema(parameter.schema || {}, swagger) || {};
    if (parameter.required === true) {
      schema.required.push(name);
    }
  }

  return schema;
}

export async function getRequestSchemaForApiPath(apiPath, options = {}) {
  const method = options?.method || 'post';
  const swaggerSource = options?.swaggerSource || 'front';
  const { swagger, sourceUrl } = await loadSwagger({ swaggerSource });
  const normalizedPath = normalizeSwaggerApiPath(apiPath);
  const normalizedMethod = String(method || 'post').trim().toLowerCase();
  const operation = swagger?.paths?.[normalizedPath]?.[normalizedMethod] || null;

  if (!operation) {
    return {
      knownPath: false,
      normalizedPath,
      method: normalizedMethod,
      sourceUrl,
      schema: null,
      properties: {},
      required: [],
    };
  }

  const bodySchema = getRequestBodySchema(operation, swagger);
  const parameterSchema = buildParametersSchema(operation, swagger);
  const schema =
    bodySchema && parameterSchema
      ? mergeSchemas(bodySchema, parameterSchema)
      : bodySchema || parameterSchema;

  const properties = schema?.properties && typeof schema.properties === 'object' ? schema.properties : {};
  const required = Array.isArray(schema?.required) ? schema.required : [];

  return {
    knownPath: true,
    normalizedPath,
    method: normalizedMethod,
    sourceUrl,
    schema,
    properties,
    required,
  };
}

export async function getRequestFieldContract(apiPath, fieldName, options = {}) {
  const requestSchema = await getRequestSchemaForApiPath(apiPath, {
    method: options?.method || 'post',
    swaggerSource: options?.swaggerSource || 'front',
  });
  const field = String(fieldName || '').trim();
  const fieldAllowed =
    !!field &&
    (Object.prototype.hasOwnProperty.call(requestSchema.properties, field) ||
      requestSchema.required.includes(field));

  return {
    ...requestSchema,
    fieldName: field,
    fieldAllowed,
    fieldRequired: !!field && requestSchema.required.includes(field),
  };
}
