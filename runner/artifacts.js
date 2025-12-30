import fs from 'fs';
import path from 'path';

function ensureDirFor(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export function writeJson(filePath, data) {
  ensureDirFor(filePath);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

export function readJson(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

export function parseArtifactValuePath(value) {
  // Example: artifacts/generate_id_response.json.data.id
  // Split into file path (ending with .json) and JSON path after first '.json'
  const jsonIdx = value.toLowerCase().indexOf('.json');
  if (jsonIdx === -1) {
    return { filePath: value, jsonPath: '' };
  }
  const filePath = value.slice(0, jsonIdx + 5);
  let jsonPath = value.slice(jsonIdx + 5);
  if (jsonPath.startsWith('.')) jsonPath = jsonPath.slice(1);
  return { filePath, jsonPath };
}

function pickRandom(container) {
  if (Array.isArray(container)) {
    if (container.length === 0) return undefined;
    const idx = Math.floor(Math.random() * container.length);
    return container[idx];
  }
  if (container && typeof container === 'object') {
    const vals = Object.values(container);
    if (vals.length === 0) return undefined;
    const idx = Math.floor(Math.random() * vals.length);
    return vals[idx];
  }
  return undefined;
}

function coerceValue(str) {
  if (/^null$/i.test(str)) return null;
  if (/^true$/i.test(str)) return true;
  if (/^false$/i.test(str)) return false;
  if (/^-?\d+(?:\.\d+)?$/.test(str)) return Number(str);
  // strip quotes if present
  const m = str.match(/^['\"](.*)['\"]$/);
  return m ? m[1] : str;
}

function applyWhere(container, clause) {
  // clause like: Field1=value|Field2=null  (OR semantics over |)
  const orParts = clause.split('|').map((s) => s.trim()).filter(Boolean);
  const arr = Array.isArray(container) ? container : (container && typeof container === 'object' ? Object.values(container) : []);
  if (arr.length === 0) return arr;
  return arr.filter((item) => {
    return orParts.some((expr) => {
      const [left, rightRaw] = expr.split('=').map((s) => s?.trim());
      if (!left) return false;
      const right = rightRaw == null ? undefined : coerceValue(rightRaw);
      const val = item?.[left];
      // strict equality incl. null/boolean/number/string
      return val === right;
    });
  });
}

export function getByPath(obj, pathStr) {
  if (!pathStr) return obj;
  const parts = pathStr.split('.');
  let cur = obj;
  for (const rawKey of parts) {
    if (cur == null) return undefined;
    const key = String(rawKey);
    if (/^random$/i.test(key)) {
      cur = pickRandom(cur);
      continue;
    }
    const whereMatch = key.match(/^where\((.*)\)$/i);
    if (whereMatch) {
      cur = applyWhere(cur, whereMatch[1]);
      continue;
    }
    cur = cur[key];
  }
  return cur;
}
