import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const artifactsDir = path.join(repoRoot, 'artifacts');
const reportsDir = path.join(repoRoot, 'reports');

function ensureDir(p) { if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true }); }

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      yield* walk(full);
    } else {
      yield full;
    }
  }
}

function moveHtmlReportsFromArtifacts() {
  const moved = [];
  ensureDir(reportsDir);
  for (const file of walk(artifactsDir)) {
    if (file.toLowerCase().endsWith('.html')) {
      const base = path.basename(file);
      let target = path.join(reportsDir, base);
      if (fs.existsSync(target)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const { name, ext } = path.parse(base);
        target = path.join(reportsDir, `${name}_migrated_${stamp}${ext}`);
      }
      fs.renameSync(file, target);
      moved.push({ from: file, to: target });
    }
  }
  return moved;
}

function removeEmptyDirs(root) {
  const removed = [];
  function recurse(dir) {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) recurse(full);
    }
    // re-read after potential removals
    try {
      const left = fs.readdirSync(dir);
      if (left.length === 0) { fs.rmdirSync(dir); removed.push(dir); }
    } catch {}
  }
  recurse(root);
  return removed;
}

function readSettingsSync() {
  const settingsPath = path.join(repoRoot, 'settings.json');
  try {
    const raw = fs.readFileSync(settingsPath, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    return {};
  }
}

function performCleanupForBase(base, cfg) {
  const moved = [];
  const removedDirs = [];
  try {
    if (cfg.includeReportsHtml) {
      // move html from artifacts to reports
      const baseArtifacts = path.join(base, 'artifacts');
      const baseReports = path.join(base, 'reports');
      if (fs.existsSync(baseArtifacts)) {
        ensureDir(baseReports);
        for (const file of walk(baseArtifacts)) {
          if (file.toLowerCase().endsWith('.html')) {
            const baseName = path.basename(file);
            let target = path.join(baseReports, baseName);
            if (fs.existsSync(target)) {
              const stamp = new Date().toISOString().replace(/[:.]/g, '-');
              const { name, ext } = path.parse(baseName);
              target = path.join(baseReports, `${name}_migrated_${stamp}${ext}`);
            }
            fs.renameSync(file, target);
            moved.push({ from: file, to: target });
          }
        }
      }
    }

    if (cfg.includeArtifacts) {
      const baseArtifacts = path.join(base, 'artifacts');
      if (fs.existsSync(baseArtifacts)) {
        fs.rmSync(baseArtifacts, { recursive: true, force: true });
        removedDirs.push(baseArtifacts);
      }
    }

    if (cfg.includeAllure) {
      const ar = path.join(base, 'allure-results');
      if (fs.existsSync(ar)) { fs.rmSync(ar, { recursive: true, force: true }); removedDirs.push(ar); }
    }

    if (cfg.includeLogs) {
      const lg = path.join(base, 'logs');
      if (fs.existsSync(lg)) {
        // remove only files inside logs, keep folder
        for (const f of fs.readdirSync(lg)) {
          try { fs.rmSync(path.join(lg, f), { recursive: true, force: true }); } catch {}
        }
        removedDirs.push(lg);
      }
    }
  } catch (e) {
    // continue
  }
  return { moved, removedDirs };
}

/**
 * Synchronous cleanup controlled by settings or forced.
 * opts: { force: boolean }
 */
export function syncCleanup(opts = {}) {
  const force = !!opts.force;
  const settings = readSettingsSync();
  const cfg = settings.cleanup || { enabled: false };
  if (!cfg.enabled && !force) {
    console.log('[cleanup] disabled in settings and not forced — skipping');
    return { skipped: true };
  }

  const scopes = cfg.scope === 'project' ? ['project'] : cfg.scope === 'xxx' ? ['xxx'] : ['project', 'xxx'];
  const results = [];
  for (const s of scopes) {
    const base = s === 'project' ? repoRoot : path.join(repoRoot, 'XXX');
    const res = performCleanupForBase(base, cfg);
    results.push({ scope: s, ...res });
  }

  console.log('[cleanup] finished', results.map(r=> ({ scope: r.scope, moved: r.moved.length, removed: r.removedDirs.length }))); 
  return results;
}

/** async wrapper kept for compatibility */
export async function cleanup(opts = {}) { return syncCleanup(opts); }

// CLI behaviour when executed directly: node tools/cleanup.js [--force]
if (process.argv && process.argv[1] && process.argv[1].endsWith(path.join('tools','cleanup.js'))) {
  const force = process.argv.includes('--force') || process.argv.includes('force');
  try { syncCleanup({ force }); } catch(e){ console.error('Cleanup CLI failed', e && e.stack ? e.stack : e); process.exitCode = 2; }
}
