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

function sanitizeUserKey(value) {
  const raw = String(value || '').trim().toLowerCase();
  return raw ? raw.replace(/[^a-z0-9._-]+/g, '_') : null;
}

export function cleanupBySettings(settings = {}, { userKey = null } = {}) {
  const cfg = settings?.cleanup || {};
  if (!cfg.enabled) return;

  const scope = (cfg.scope || 'user').toLowerCase();
  const includeLogs = !!cfg.includeLogs;
  const includeAllure = cfg.includeAllure !== false; // default true
  const includeArtifacts = cfg.includeArtifacts !== false; // default true
  const includeReportsHtml = !!cfg.includeReportsHtml;
  const safeUserKey = sanitizeUserKey(userKey);

  if (includeArtifacts) {
    if (scope === 'user' && safeUserKey) {
      rmrf(safeResolve('artifacts', 'users', safeUserKey));
      if (safeUserKey === 'common') {
        rmrf(safeResolve('artifacts', 'common'));
      }
      // Legacy cleanup: старые пути без user scope.
      const legacy = cfg.removeLegacy !== false; // default true
      if (legacy) {
        rmrf(safeResolve('artifacts', 'scenarios'));
        // Частые домены
        ;['address','aml','portfolio','billing','admin'].forEach(d=>{
          try { rmrf(safeResolve('artifacts', d)); } catch {}
        });
      }
    } else if (scope === 'all') {
      rmrf(safeResolve('artifacts'));
    }
  }

  if (includeAllure) {
    if (scope === 'user' && safeUserKey) {
      rmrf(safeResolve('allure-results', safeUserKey));
      // legacy root cleanup: оставляем общий allure-results
    } else if (scope === 'all') {
      rmrf(safeResolve('allure-results'));
    }
  }

  if (includeLogs) {
    if (scope === 'user' && safeUserKey) {
      const logDir = safeUserKey === 'common'
        ? safeResolve('logs', 'common')
        : safeResolve('logs', 'users', safeUserKey);
      rmrf(logDir);
    } else if (scope === 'all') {
      rmrf(safeResolve('logs'));
    }
  }

  if (includeReportsHtml) {
    if (scope === 'user' && safeUserKey) {
      rmrf(safeResolve('reports', safeUserKey));
    } else if (scope === 'all') {
      rmrf(safeResolve('reports'));
    }
  }
}
