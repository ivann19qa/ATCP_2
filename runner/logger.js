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
    write('console', level, msg);
    write('file', level, msg);
  }

  return {
    debug: (m) => log('debug', m),
    info: (m) => log('info', m),
    warn: (m) => log('warn', m),
    error: (m) => log('error', m),
    close: () => { if (fileStream) fileStream.end(); },
  };
}

