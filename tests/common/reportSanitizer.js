const DEFAULT_PLACEHOLDER = '[hidden]';
const SENSITIVE_KEYS = new Set(['logo']);

function isPlainObject(value) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function sanitizeNode(value, placeholder) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNode(item, placeholder));
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      const normalizedKey = key.toLowerCase();
      const isSensitive =
        SENSITIVE_KEYS.has(normalizedKey) ||
        normalizedKey.includes('logo');
      if (isSensitive) {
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
