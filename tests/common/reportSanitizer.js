const DEFAULT_PLACEHOLDER = '[hidden]';
const SENSITIVE_KEYS = new Set([
  'logo',
  'token',
  'authtoken',
  'sessiontoken',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'xauthtoken',
  'pincode',
  'password',
  'secret',
  'manualentrysetupcode',
  'validatecode',
  'twofacode',
]);
const SAFE_METADATA_KEYS = new Set([
  'tokensource',
  'responsetokenpresent',
  'dbproxytransactionidpresent',
]);

function isPlainObject(value) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function normalizeKey(key) {
  return String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function isSensitiveKey(key) {
  const normalizedKey = normalizeKey(key);
  if (!normalizedKey || SAFE_METADATA_KEYS.has(normalizedKey)) return false;

  // Комментарий: маскируем только сами секреты, а не диагностические поля рядом с ними.
  return (
    SENSITIVE_KEYS.has(normalizedKey) ||
    normalizedKey.includes('logo') ||
    normalizedKey.endsWith('token') ||
    normalizedKey.endsWith('secret') ||
    normalizedKey.endsWith('password') ||
    normalizedKey.endsWith('pincode') ||
    normalizedKey.endsWith('validatecode') ||
    normalizedKey.endsWith('twofacode') ||
    normalizedKey.endsWith('manualentrysetupcode')
  );
}

function sanitizeNode(value, placeholder) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNode(item, placeholder));
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (isSensitiveKey(key)) {
        out[key] = placeholder;
      } else {
        out[key] = sanitizeNode(val, placeholder);
      }
    }
    return out;
  }
  return value;
}

export function sanitizeForReporting(value, { placeholder = DEFAULT_PLACEHOLDER } = {}) {
  return sanitizeNode(value, placeholder);
}
