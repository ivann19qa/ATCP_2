import fs from 'fs';
import path from 'path';

function formatDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

function ensureDirFor(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function resolvePattern(p, dateStr) {
  return p.replaceAll('{date}', dateStr);
}

const ICON_REPLACEMENTS = [
  ['\u25B6', '->'], // ▶
  ['\u25BA', '->'], // ►
  ['\u25B8', '->'], // ▸
  ['\u25CF', '*'],  // ●
  ['\u2022', '*'],  // •
  ['\u2605', '*'],  // ★
  ['\u2606', '*'],  // ☆
  ['\u2705', 'OK'], // ✅
  ['\u2713', 'OK'], // ✓
  ['\u2714', 'OK'], // ✔
  ['\u2716', 'X'],  // ✖
  ['\u274C', 'X'],  // ❌
  ['\u26A0', 'WARN'], // ⚠
  ['\u2757', '!'],   // ❗
  ['\u2023', '>'],   // ‣
  ['\u2026', '...'], // …
  ['\u2219', '*'],   // ∙
  ['\uFE0F', ''],    // variation selector-16
];

function sanitizeMessage(input) {
  if (input === undefined || input === null) return '';
  let text = typeof input === 'string' ? input : String(input);
  for (const [needle, replacement] of ICON_REPLACEMENTS) {
    if (text.includes(needle)) {
      text = text.split(needle).join(replacement);
    }
  }
  // Strip remaining control characters except CR/LF/TAB.
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ');
}

export function createLogger(settings = {}) {
  const cfg = settings?.logging || {};
  const consoleCfg = cfg.console || { enabled: true, level: 'info', format: 'simple' };
  const fileCfg = cfg.file || { enabled: false };
  const dateStr = formatDate();
  let fileStream = null;

  if (fileCfg.enabled && fileCfg.path) {
    const filePath = resolvePattern(fileCfg.path, dateStr);
    ensureDirFor(filePath);
    fileStream = fs.createWriteStream(filePath, { flags: 'a', encoding: 'utf8' });
  }

  const levels = ['debug', 'info', 'warn', 'error'];
  const minConsoleIdx = levels.indexOf(consoleCfg.level || 'info');
  const minFileIdx = levels.indexOf(fileCfg.level || 'debug');

  function write(where, level, msg) {
    const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${msg}`;
    if (where === 'console' && consoleCfg.enabled && levels.indexOf(level) >= minConsoleIdx) {
      const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
      fn(line);
    }
    if (where === 'file' && fileStream && levels.indexOf(level) >= minFileIdx) {
      fileStream.write(line + '\n');
    }
  }

  function log(level, msg) {
    const safeMsg = sanitizeMessage(msg);
    write('console', level, safeMsg);
    write('file', level, safeMsg);
  }

  return {
    debug: (m) => log('debug', m),
    info: (m) => log('info', m),
    warn: (m) => log('warn', m),
    error: (m) => log('error', m),
    close: () => { if (fileStream) fileStream.end(); },
  };
}

