#!/usr/bin/env node
import http from "http";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
import { resolveFromRepo } from "../../lib/common/env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const repoRoot = resolveFromRepo(".");
const webRoot = __dirname;
const defaultCatalogRel = "scenarios/catalog.yaml";
const reportsRoot = resolveFromRepo("reports");
const maxBodyBytes = 5 * 1024 * 1024;
const maxLogLines = 2000;

const port = normalizePort(process.env.GUI_PORT) || 3030;

const runs = new Map();
// Храним последние запуски для панели логов GUI.
const runHistory = [];
const maxRunHistory = 30;
let runCounter = 0;

function normalizePort(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function normalizeLimit(value, fallback, max) {
  // Ограничиваем лимиты для списков в API.
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(Math.floor(parsed), max);
}

function escapeRegExp(value) {
  // Экранируем строку для безопасной подстановки в RegExp.
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sendJson(res, status, payload) {
  const data = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(data),
  });
  res.end(data);
}

function sendText(res, status, text, contentType = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": contentType });
  res.end(text);
}

function getContentType(extension) {
  // Базовый маппинг MIME-типов для файлов отчетов.
  switch (extension) {
    case ".html":
    case ".htm":
      return "text/html; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".csv":
      return "text/csv; charset=utf-8";
    case ".txt":
      return "text/plain; charset=utf-8";
    case ".xml":
      return "application/xml; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    case ".js":
      return "text/javascript; charset=utf-8";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".svg":
      return "image/svg+xml";
    case ".pdf":
      return "application/pdf";
    case ".zip":
      return "application/zip";
    case ".xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case ".xls":
      return "application/vnd.ms-excel";
    default:
      return "application/octet-stream";
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBodyBytes) {
        reject(new Error("Слишком большой запрос"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function safeResolveRepoPath(inputPath) {
  // Ограничиваем доступ только путями внутри репозитория.
  const raw = String(inputPath || "").trim();
  if (!raw) throw new Error("Путь не указан");
  const resolved = path.isAbsolute(raw) ? raw : resolveFromRepo(raw);
  const normalized = path.resolve(resolved);
  const rootNormalized = path.resolve(repoRoot);
  if (normalized !== rootNormalized && !normalized.startsWith(rootNormalized + path.sep)) {
    throw new Error("Путь вне репозитория");
  }
  return normalized;
}

function safeResolveScenarioPath(inputPath) {
  const normalized = safeResolveRepoPath(inputPath);
  const scenariosRoot = path.resolve(resolveFromRepo("scenarios"));
  if (normalized !== scenariosRoot && !normalized.startsWith(scenariosRoot + path.sep)) {
    throw new Error("Разрешены только файлы из scenarios");
  }
  return normalized;
}

function safeResolveReportsFile(inputPath) {
  // Ограничиваем доступ только файлами внутри reports.
  const raw = String(inputPath || "").trim();
  if (!raw) throw new Error("Путь не указан");
  const resolved = path.isAbsolute(raw) ? raw : path.resolve(reportsRoot, raw);
  const normalized = path.resolve(resolved);
  const rootNormalized = path.resolve(reportsRoot);
  if (normalized !== rootNormalized && !normalized.startsWith(rootNormalized + path.sep)) {
    throw new Error("Путь вне reports");
  }
  return normalized;
}

function safeResolveReportsPath(inputPath) {
  // Разрешаем только HTML-отчеты для API /api/report.
  const normalized = safeResolveReportsFile(inputPath);
  if (!normalized.toLowerCase().endsWith(".html")) {
    throw new Error("Разрешены только HTML-отчеты");
  }
  return normalized;
}

function detectEol(content) {
  return content.includes("\r\n") ? "\r\n" : "\n";
}

function parseRepeat(value) {
  if (!value) return 1;
  const normalized = String(value).trim().toLowerCase();
  const raw = normalized.startsWith("repeat=") ? normalized.slice("repeat=".length) : normalized;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 1;
}

function resolveCatalogEntryPath(entryPath, catalogDir) {
  // Приводим путь из каталога к абсолютному с учетом расположения каталога.
  if (!entryPath) return null;
  if (path.isAbsolute(entryPath)) return entryPath;
  const normalized = String(entryPath).replace(/\\/g, "/");
  if (normalized.startsWith("scenarios/")) {
    return resolveFromRepo(normalized);
  }
  return path.resolve(catalogDir, entryPath);
}

function resolveScenarioPath(inputPath) {
  // Ищем сценарий по прямому пути или по basename внутри scenarios.
  if (!inputPath) return null;
  const direct = path.isAbsolute(inputPath) ? inputPath : resolveFromRepo(inputPath);
  if (fs.existsSync(direct)) return path.resolve(direct);
  const scenRoot = resolveFromRepo("scenarios");
  const targetName = path.basename(inputPath);
  if (!targetName) return null;
  const stack = [scenRoot];
  while (stack.length) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile() && entry.name === targetName) return full;
    }
  }
  return null;
}

function scanReports(limit) {
  // Собираем список HTML-отчетов из папки reports.
  if (!fs.existsSync(reportsRoot)) return [];
  const maxCount = normalizeLimit(limit, 10, 200);
  const items = [];
  const stack = [reportsRoot];
  while (stack.length) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) {
        const stat = fs.statSync(full);
        items.push({
          path: path.relative(reportsRoot, full).replace(/\\/g, "/"),
          mtimeMs: stat.mtimeMs,
          size: stat.size,
        });
      }
    }
  }
  items.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return items.slice(0, maxCount);
}

function rewriteReportLinks(html) {
  // Подменяем file:// ссылки на HTTP-ссылки сервера.
  if (!html) return html;
  const reportsUrl = reportsRoot.replace(/\\/g, "/");
  const escaped = escapeRegExp(reportsUrl);
  const patternWithSlash = new RegExp(`file:///${escaped}/`, "gi");
  const patternNoSlash = new RegExp(`file:///${escaped}`, "gi");
  return html.replace(patternWithSlash, "/reports/").replace(patternNoSlash, "/reports");
}

function sendReportFile(res, absolutePath) {
  // Отдаем файл отчета, для HTML подменяем file:// ссылки.
  const extension = path.extname(absolutePath).toLowerCase();
  if (extension === ".html" || extension === ".htm") {
    const html = fs.readFileSync(absolutePath, "utf8");
    const fixed = rewriteReportLinks(html);
    sendText(res, 200, fixed, "text/html; charset=utf-8");
    return;
  }
  const data = fs.readFileSync(absolutePath);
  res.writeHead(200, {
    "Content-Type": getContentType(extension),
    "Content-Length": data.length,
  });
  res.end(data);
}

function splitLineComment(line) {
  const idx = line.indexOf("#");
  if (idx === -1) return { body: line, comment: "" };
  return { body: line.slice(0, idx), comment: line.slice(idx) };
}

function parseCatalogContent(content, catalogPath) {
  // Парсим catalog.yaml построчно, чтобы сохранить структуру и комментарии.
  const lines = content.split(/\r?\n/);
  const catalogDir = catalogPath ? path.dirname(catalogPath) : repoRoot;
  const entries = [];
  lines.forEach((line, lineIndex) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const { body, comment } = splitLineComment(line);
    const bodyTrim = body.trim();
    if (!bodyTrim) return;
    const parts = bodyTrim.split("|").map((item) => item.trim());
    const file = parts[0];
    if (!file || !/\.ya?ml$/i.test(file)) return;
    const flag = (parts[1] || "").toLowerCase();
    const enabled = ["true", "1", "yes"].includes(flag);
    const repeat = parseRepeat(parts[2]);
    const resolvedCandidate = resolveCatalogEntryPath(file, catalogDir);
    let resolvedPath = null;
    if (resolvedCandidate && fs.existsSync(resolvedCandidate)) {
      resolvedPath = resolvedCandidate;
    } else {
      const fallback = resolveScenarioPath(file);
      if (fallback) resolvedPath = fallback;
    }
    entries.push({
      lineIndex,
      file,
      enabled,
      repeat,
      comment: comment || "",
      resolvedPath: resolvedPath
        ? path.relative(repoRoot, resolvedPath).replace(/\\/g, "/")
        : null,
    });
  });
  return { lines, entries };
}

function formatCatalogEntry(entry) {
  const flag = entry.enabled ? "true" : "false";
  const repeatPart = entry.repeat && entry.repeat > 1 ? ` | repeat=${entry.repeat}` : "";
  const base = `${entry.file} | ${flag}${repeatPart}`;
  return entry.comment ? `${base} ${entry.comment}` : base;
}

function updateCatalogContent(content, updates) {
  const eol = detectEol(content);
  const parsed = parseCatalogContent(content);
  const entryMap = new Map(parsed.entries.map((entry) => [entry.lineIndex, entry]));
  const updateMap = new Map(updates.map((entry) => [entry.lineIndex, entry]));

  const newLines = parsed.lines.map((line, index) => {
    const original = entryMap.get(index);
    const update = updateMap.get(index);
    if (!original || !update) return line;
    const merged = { ...original, ...update };
    return formatCatalogEntry(merged);
  });

  const result = newLines.join(eol);
  return content.endsWith(eol) ? result + eol : result;
}

function broadcastRun(run, event, payload) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const stream of run.streams) {
    stream.write(data);
  }
}

function appendRunOutput(run, chunk, stream) {
  const text = chunk.toString("utf8");
  const pieces = text.split(/\r?\n/);
  pieces.forEach((line) => {
    if (line === "") return;
    const item = { stream, text: line, ts: Date.now() };
    run.lines.push(item);
    if (run.lines.length > maxLogLines) {
      run.lines.splice(0, run.lines.length - maxLogLines);
    }
    broadcastRun(run, "line", item);
  });
}

function pushRunHistory(run) {
  // Сохраняем последние запуски для панели логов.
  runHistory.unshift(run);
  if (runHistory.length > maxRunHistory) {
    runHistory.length = maxRunHistory;
  }
}

function getRunHistory(limit) {
  // Готовим безопасный список запусков для ответа API.
  const maxCount = normalizeLimit(limit, 15, maxRunHistory);
  return runHistory.slice(0, maxCount).map((run) => ({
    id: run.id,
    label: run.label,
    status: run.status,
    code: run.code,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  }));
}

function createRun({ label, args }) {
  // Запускаем раннер и собираем stdout/stderr для UI.
  const id = String(++runCounter);
  const run = {
    id,
    label,
    status: "running",
    code: null,
    startedAt: Date.now(),
    finishedAt: null,
    lines: [],
    streams: new Set(),
    child: null,
  };

  const child = spawn(process.execPath, args, {
    cwd: repoRoot,
    env: { ...process.env },
    windowsHide: true,
  });
  run.child = child;

  child.stdout.on("data", (chunk) => appendRunOutput(run, chunk, "stdout"));
  child.stderr.on("data", (chunk) => appendRunOutput(run, chunk, "stderr"));

  child.on("close", (code) => {
    run.status = code === 0 ? "passed" : "failed";
    run.code = code;
    run.finishedAt = Date.now();
    broadcastRun(run, "status", {
      status: run.status,
      code: run.code,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
    });
    broadcastRun(run, "end", {
      status: run.status,
      code: run.code,
    });
  });

  child.on("error", (err) => {
    run.status = "failed";
    run.code = 1;
    run.finishedAt = Date.now();
    broadcastRun(run, "status", { status: run.status, code: run.code });
    broadcastRun(run, "line", { stream: "stderr", text: err.message, ts: Date.now() });
    broadcastRun(run, "end", { status: run.status, code: run.code });
  });

  runs.set(id, run);
  pushRunHistory(run);
  return run;
}

function handleRunStream(req, res, run) {
  // SSE-стрим логов и статуса запуска.
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.write("\n");

  const initial = {
    status: run.status,
    code: run.code,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  };
  res.write(`event: status\ndata: ${JSON.stringify(initial)}\n\n`);
  run.lines.forEach((line) => {
    res.write(`event: line\ndata: ${JSON.stringify(line)}\n\n`);
  });

  run.streams.add(res);
  req.on("close", () => {
    run.streams.delete(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;

    if (req.method === "GET" && pathname === "/") {
      const htmlPath = path.join(webRoot, "index.html");
      if (!fs.existsSync(htmlPath)) {
        sendText(res, 404, "index.html не найден");
        return;
      }
      const data = fs.readFileSync(htmlPath);
      sendText(res, 200, data, "text/html; charset=utf-8");
      return;
    }

    if (req.method === "GET" && pathname === "/api/info") {
      sendJson(res, 200, {
        repoRoot,
        defaultCatalogPath: defaultCatalogRel,
        reportsDir: reportsRoot,
        logsDir: resolveFromRepo("logs"),
      });
      return;
    }

    if (req.method === "GET" && pathname === "/api/runs") {
      // Возвращаем последние запуски для панели логов.
      const limit = url.searchParams.get("limit");
      sendJson(res, 200, { runs: getRunHistory(limit) });
      return;
    }

    if (req.method === "GET" && pathname === "/api/reports") {
      // Отдаем список HTML-отчетов из reports.
      const limit = url.searchParams.get("limit");
      sendJson(res, 200, { reports: scanReports(limit) });
      return;
    }

    if (req.method === "GET" && pathname === "/api/report") {
      // Отдаем HTML-отчет по относительному пути.
      const targetPath = url.searchParams.get("path");
      const absolutePath = safeResolveReportsPath(targetPath);
      if (!fs.existsSync(absolutePath)) {
        sendText(res, 404, "Отчет не найден");
        return;
      }
      sendReportFile(res, absolutePath);
      return;
    }

    if (req.method === "GET" && pathname.startsWith("/reports/")) {
      // Статическая раздача отчетов, чтобы работали вложенные ссылки.
      const relPath = decodeURIComponent(pathname.slice("/reports/".length));
      const absolutePath = safeResolveReportsFile(relPath);
      if (!fs.existsSync(absolutePath)) {
        sendText(res, 404, "Отчет не найден");
        return;
      }
      sendReportFile(res, absolutePath);
      return;
    }

    if (req.method === "GET" && pathname === "/api/catalog") {
      const targetPath = url.searchParams.get("path") || defaultCatalogRel;
      const absolutePath = safeResolveRepoPath(targetPath);
      if (!fs.existsSync(absolutePath)) {
        sendText(res, 404, "Каталог не найден");
        return;
      }
      const content = fs.readFileSync(absolutePath, "utf8");
      const parsed = parseCatalogContent(content, absolutePath);
      sendJson(res, 200, {
        path: path.relative(repoRoot, absolutePath).replace(/\\/g, "/"),
        entries: parsed.entries,
      });
      return;
    }

    if (req.method === "PUT" && pathname === "/api/catalog") {
      const body = await readBody(req);
      const payload = JSON.parse(body || "{}");
      const targetPath = payload.path || defaultCatalogRel;
      const absolutePath = safeResolveRepoPath(targetPath);
      if (!fs.existsSync(absolutePath)) {
        sendText(res, 404, "Каталог не найден");
        return;
      }
      if (!Array.isArray(payload.entries)) {
        sendText(res, 400, "entries должен быть массивом");
        return;
      }
      const content = fs.readFileSync(absolutePath, "utf8");
      const updated = updateCatalogContent(content, payload.entries);
      fs.writeFileSync(absolutePath, updated, "utf8");
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "GET" && pathname === "/api/scenario") {
      const targetPath = url.searchParams.get("path");
      const absolutePath = safeResolveScenarioPath(targetPath);
      if (!fs.existsSync(absolutePath)) {
        sendText(res, 404, "Сценарий не найден");
        return;
      }
      const content = fs.readFileSync(absolutePath, "utf8");
      sendJson(res, 200, {
        path: path.relative(repoRoot, absolutePath).replace(/\\/g, "/"),
        content,
      });
      return;
    }

    if (req.method === "PUT" && pathname === "/api/scenario") {
      const body = await readBody(req);
      const payload = JSON.parse(body || "{}");
      const absolutePath = safeResolveScenarioPath(payload.path);
      if (payload.content === undefined || payload.content === null) {
        sendText(res, 400, "content пустой");
        return;
      }
      fs.writeFileSync(absolutePath, payload.content, "utf8");
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && pathname === "/api/run/catalog") {
      const body = await readBody(req);
      const payload = JSON.parse(body || "{}");
      const catalogPath = payload.catalogPath || defaultCatalogRel;
      const absolutePath = safeResolveRepoPath(catalogPath);
      if (!fs.existsSync(absolutePath)) {
        sendText(res, 404, "Каталог не найден");
        return;
      }
      const args = [path.join(repoRoot, "runner", "runControllerCatalog.js"), "--catalog", catalogPath];
      if (payload.envFile) args.push("--env-file", payload.envFile);
      if (payload.user) args.push("--user", payload.user);
      if (payload.failFast) args.push("--fail-fast");
      const run = createRun({ label: `catalog:${catalogPath}`, args });
      sendJson(res, 200, { runId: run.id });
      return;
    }

    if (req.method === "POST" && pathname === "/api/run/scenario") {
      const body = await readBody(req);
      const payload = JSON.parse(body || "{}");
      if (!payload.filePath) {
        sendText(res, 400, "filePath обязателен");
        return;
      }
      const absolutePath = safeResolveScenarioPath(payload.filePath);
      if (!fs.existsSync(absolutePath)) {
        sendText(res, 404, "Сценарий не найден");
        return;
      }
      const args = [path.join(repoRoot, "runner", "runControllerScenarioOnly.js"), "--file", payload.filePath];
      if (payload.envFile) args.push("--env", payload.envFile);
      if (payload.user) args.push("--user", payload.user);
      const run = createRun({ label: `scenario:${payload.filePath}`, args });
      sendJson(res, 200, { runId: run.id });
      return;
    }

    if (req.method === "GET" && pathname.startsWith("/api/run/") && pathname.endsWith("/stream")) {
      const runId = pathname.split("/")[3];
      const run = runs.get(runId);
      if (!run) {
        sendText(res, 404, "Запуск не найден");
        return;
      }
      handleRunStream(req, res, run);
      return;
    }

    if (req.method === "POST" && pathname.startsWith("/api/run/") && pathname.endsWith("/stop")) {
      const runId = pathname.split("/")[3];
      const run = runs.get(runId);
      if (!run || !run.child) {
        sendText(res, 404, "Запуск не найден");
        return;
      }
      run.child.kill();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "GET" && pathname.startsWith("/api/run/")) {
      const runId = pathname.split("/")[3];
      const run = runs.get(runId);
      if (!run) {
        sendText(res, 404, "Запуск не найден");
        return;
      }
      sendJson(res, 200, {
        id: run.id,
        status: run.status,
        code: run.code,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
      });
      return;
    }

    sendText(res, 404, "Маршрут не найден");
  } catch (err) {
    sendText(res, 500, err.message || "Ошибка сервера");
  }
});

server.listen(port, () => {
  console.log(`[gui] Запуск: http://localhost:${port}`);
  console.log(`[gui] Каталог по умолчанию: ${defaultCatalogRel}`);
});
