import fs from 'fs';
import path from 'path';
import { resolveFromRepo } from '../lib/common/env.js';

function safeResolve(...segments) {
  const full = resolveFromRepo(...segments);
  const root = resolveFromRepo('.');
  const rel = path.relative(root, full);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Unsafe path outside repo: ${full}`);
  }
  return full;
}

function rmrf(targetPath) {
  try {
    if (fs.existsSync(targetPath)) {
      fs.rmSync(targetPath, { recursive: true, force: true });
    }
  } catch {}
}

export function cleanupBySettings(settings = {}, { userKey = null } = {}) {
  const cfg = settings?.cleanup || {};
  if (!cfg.enabled) return;

  const scope = (cfg.scope || 'user').toLowerCase();
  const includeLogs = !!cfg.includeLogs;
  const includeAllure = cfg.includeAllure !== false; // default true
  const includeArtifacts = cfg.includeArtifacts !== false; // default true
  const includeReportsHtml = !!cfg.includeReportsHtml;

  if (includeArtifacts) {
    if (scope === 'user' && userKey) {
      rmrf(safeResolve('artifacts', 'users', userKey));
      // Legacy cleanup: старые пути без user scope
      const legacy = cfg.removeLegacy !== false; // default true
      if (legacy) {
        rmrf(safeResolve('artifacts', 'scenarios'));
        // частые домены
        ;['address','aml','portfolio','billing','admin'].forEach(d=>{
          try { rmrf(safeResolve('artifacts', d)); } catch {}
        });
      }
    } else if (scope === 'all') {
      rmrf(safeResolve('artifacts'));
    }
  }

  if (includeAllure) {
    if (scope === 'user' && userKey) {
      rmrf(safeResolve('allure-results', userKey));
      // legacy root cleanup
      if (cfg.removeLegacy !== false) {
        // оставляем общий allure-results, но можно чистить пустые хвосты отдельно
      }
    } else if (scope === 'all') {
      rmrf(safeResolve('allure-results'));
    }
  }

  if (includeLogs) {
    if (scope === 'user' && userKey) {
      // логи у нас общие; чистим все или можно добавить логи по пользователю позже
      rmrf(safeResolve('logs'));
    } else if (scope === 'all') {
      rmrf(safeResolve('logs'));
    }
  }

  if (includeReportsHtml && scope === 'all') {
    rmrf(safeResolve('reports'));
  }
}
