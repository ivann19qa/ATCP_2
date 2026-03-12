import fs from 'fs';
import path from 'path';
import { resolveFromRepo } from '../lib/common/env.js';
import { getSettings } from '../tests/common/settings.js';

const DEFAULT_TEMPLATE = 'reports/{scenario}_{date}.html';
const STATUS_ORDER = ['passed', 'failed', 'skipped', 'broken'];

function sanitizeUserScope(value) {
  const raw = String(value || process.env.AUTO_USER_KEY || 'session').trim().toLowerCase();
  const cleaned = raw.replace(/[^a-z0-9._@-]+/g, '_').replace(/_+/g, '_');
  return cleaned || 'session';
}

function sanitizeScenarioName(value) {
  const raw = String(value || 'scenario').trim();
  if (!raw) return 'scenario';
  const collapsed = raw.replace(/\s+/g, '');
  const cleaned = collapsed.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/_+/g, '_');
  return cleaned || 'scenario';
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function formatTime(date) {
  // Включаем секунды и миллисекунды, чтобы имена файлов были уникальными даже при частых запусках
  return date.toISOString().slice(11, 23).replace(/[:.]/g, '-');
}

function formatDateTimeStamp(date) {
  return `${formatDate(date)}_${formatTime(date)}`;
}

function fillTemplate(template, values) {
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key) => {
    const lower = key.toLowerCase();
    return values[lower] ?? '';
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatJson(data) {
  if (data === null || data === undefined) return '';
  if (typeof data === 'string') return data;
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return String(data);
  }
}

function formatDuration(milliseconds) {
  if (!milliseconds || !isFinite(milliseconds)) return 'n/a';
  // Переходим на минуты/часы для длинных интервалов, чтобы читать было проще.
  if (milliseconds < 1000) return `${milliseconds} мс`;
  const seconds = milliseconds / 1000;
  if (seconds < 60) return `${seconds.toFixed(2)} с`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${minutes.toFixed(2)} мин`;
  const hours = minutes / 60;
  return `${hours.toFixed(2)} ч`;
}

function toFileUrl(filePath) {
  if (!filePath) return '';
  const raw = String(filePath || '').trim();
  if (!raw) return '';
  if (/^file:\/\//i.test(raw)) return raw;
  // Преобразуем путь в file:// URL, чтобы ссылка открывалась из локального HTML.
  const absolutePath = path.isAbsolute(raw) ? raw : resolveFromRepo(raw);
  const normalized = absolutePath.replace(/\\/g, '/');
  if (/^[a-zA-Z]:\//.test(normalized)) return `file:///${normalized}`;
  return `file://${normalized}`;
}

function resolveResponseAbsolutePath(info) {
  if (!info) return null;
  if (info.absolutePath && path.isAbsolute(info.absolutePath)) return info.absolutePath;
  if (info.absolutePath) return path.resolve(info.absolutePath);
  if (info.relativePath) return resolveFromRepo(info.relativePath);
  return null;
}

function renderResponseLink(linkInfo, inline = false) {
  const absolutePath = resolveResponseAbsolutePath(linkInfo);
  if (!absolutePath) return '';
  let folderPath = linkInfo?.folderPath || path.dirname(absolutePath);
  if (folderPath && !path.isAbsolute(folderPath)) {
    folderPath = resolveFromRepo(folderPath);
  }
  const fileName = linkInfo?.fileName || path.basename(absolutePath);
  const sizeLabel = linkInfo?.sizeLabel ? String(linkInfo.sizeLabel) : '';
  const sizeSegment = sizeLabel
    ? `&nbsp;&nbsp;<span class="response-artifact-size">${escapeHtml(sizeLabel)}</span>`
    : '';
  const containerClass = inline ? 'response-artifact-inline' : 'response-artifact-block';
  const copyTarget = folderPath || absolutePath;
  const blockContent = `
    <div class="${containerClass}">
      <p>Ответ сохранён как файл-артефакт.</p>
      <p>Файл: <strong>${escapeHtml(fileName)}</strong>${sizeSegment}</p>
      <p>Путь: ${escapeHtml(absolutePath)}</p>
      <button type="button"
        class="response-copy-button"
        data-copy-path="${escapeHtml(copyTarget)}"
        onclick="return copyResponseArtifact(event);">
        Скопировать путь к директории
      </button>
      <span class="response-copy-notice"></span>
    </div>
  `;
  if (inline) {
    return blockContent;
  }
  return `
    <details class="response-artifact-details">
      <summary>Ответ</summary>
      ${blockContent}
    </details>
  `;
}

function buildDetailsBlock(label, data) {
  if (data === undefined || data === null || data === '') return '';
  return `
    <details>
      <summary>${escapeHtml(label)}</summary>
      <pre>${escapeHtml(formatJson(data))}</pre>
    </details>
  `;
}

function renderHierarchy(entries, includeDetails) {
  if (!entries.length) {
    return '<p class="empty">Нет шагов для отображения.</p>';
  }
  return entries
    .map(entry => {
      const statusClass = `status-${entry.status}`;
      const errorBlock = entry.errorMessage
        ? `<div class="error">Ошибка: ${escapeHtml(entry.errorMessage)}</div>`
        : '';
      const requestBlock = includeDetails ? buildDetailsBlock('Запрос', entry.request) : '';
      const responseBlock = entry.responseLink
        ? renderResponseLink(entry.responseLink)
        : includeDetails
        ? buildDetailsBlock('Ответ', entry.response)
        : '';
      const titleHtml = entry.titleHtml || escapeHtml(entry.title);
      const endpointLabel = entry.endpoint || 'n/a';
      const endpointCombined = entry.targetEndpoint
        ? `${endpointLabel} -> ${entry.targetEndpoint}`
        : endpointLabel;
      const controllerLine = entry.targetController
        ? `<span>Контроллер: ${escapeHtml(entry.targetController)}</span>`
        : '';
      const pathLine = entry.targetPath ? `<span>API: ${escapeHtml(entry.targetPath)}</span>` : '';
      const downloadLine = entry.downloadFile
        ? `<span>Файл: ${escapeHtml(entry.downloadFile)}</span>`
        : '';
      return `
        <article class="step-card ${statusClass}">
          <header>
            <span class="order">#${entry.order}</span>
             <span class="title">${titleHtml}</span>
            <span class="status">${escapeHtml(entry.status.toUpperCase())}</span>
          </header>
          <div class="meta">
            <span>Endpoint: ${escapeHtml(endpointCombined)}</span>
            <span>Начало: ${escapeHtml(entry.startedAtIso || '')}</span>
            <span>Длительность: ${formatDuration(entry.durationMs)}</span>
            ${controllerLine}
            ${pathLine}
            ${downloadLine}
          </div>
          ${errorBlock}
          ${requestBlock}
          ${responseBlock}
        </article>
      `;
    })
    .join('\n');
}

function renderTable(entries, includeDetails) {
  if (!entries.length) {
    return '<p class="empty">Нет шагов для отображения.</p>';
  }
  const rows = entries
    .map(entry => {
      const statusClass = `status-${entry.status}`;
      const titleHtml = entry.titleHtml || escapeHtml(entry.title);
      const responseDetailsBlock = entry.responseLink
        ? renderResponseLink(entry.responseLink, true)
        : buildDetailsBlock('Ответ', entry.response);
      const detailsCell = includeDetails
        ? `<td>${buildDetailsBlock('Запрос', entry.request)}${responseDetailsBlock}</td>`
        : '';
      const errorCell = entry.errorMessage ? escapeHtml(entry.errorMessage) : '';
      const endpointLabel = entry.endpoint || 'n/a';
      const endpointCombined = entry.targetEndpoint
        ? `${endpointLabel} -> ${entry.targetEndpoint}`
        : endpointLabel;
      const controllerCell = entry.targetController ? escapeHtml(entry.targetController) : '';
      const pathCell = entry.targetPath ? escapeHtml(entry.targetPath) : '';
      const downloadParts = [];
      if (entry.downloadFile) downloadParts.push(`<span>${escapeHtml(entry.downloadFile)}</span>`);
      if (entry.responseLink) downloadParts.push(renderResponseLink(entry.responseLink, true));
      const downloadCell = downloadParts.join('<br/>');
      return `
        <tr class="${statusClass}">
          <td>#${entry.order}</td>
          <td>${titleHtml}</td>
          <td>${escapeHtml(endpointCombined)}</td>
          <td>${controllerCell}</td>
          <td>${pathCell}</td>
          <td>${escapeHtml(entry.startedAtIso || '')}</td>
          <td>${formatDuration(entry.durationMs)}</td>
          <td>${escapeHtml(entry.status.toUpperCase())}</td>
          <td>${errorCell}</td>
          <td>${downloadCell}</td>
          ${includeDetails ? detailsCell : ''}
        </tr>
      `;
    })
    .join('\n');

  const detailsHeader = includeDetails ? '<th>Детали</th>' : '';

  return `
    <table class="steps-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Шаг</th>
          <th>Endpoint</th>
          <th>Контроллер</th>
          <th>API</th>
          <th>Начало (UTC)</th>
          <th>Длительность</th>
          <th>Статус</th>
          <th>Ошибка</th>
          <th>Файл</th>
          ${detailsHeader}
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  `;
}

function buildHtml({ scenarioName, entries, startedAt, finishedAt, userScope, includeDetails, hierarchy }) {
  const total = entries.length;
  const counts = entries.reduce(
    (acc, entry) => {
      const status = entry.status || 'unknown';
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    },
    {}
  );
  const startedIso = startedAt ? new Date(startedAt).toISOString() : '';
  const finishedIso = finishedAt ? new Date(finishedAt).toISOString() : '';
  const totalDuration = startedAt && finishedAt ? finishedAt - startedAt : 0;

  const summaryItems = STATUS_ORDER.map(status => {
    if (!counts[status]) return '';
    return `<span class="summary-item ${status}">${status}: ${counts[status]}</span>`;
  })
    .filter(Boolean)
    .join('');

  const content = hierarchy ? renderHierarchy(entries, includeDetails) : renderTable(entries, includeDetails);

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <title>Сценарий автотестов: ${escapeHtml(scenarioName)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; margin: 20px; background: #f8f9fa; color: #222; }
    header { margin-bottom: 20px; }
    h1 { margin: 0 0 10px 0; }
    .meta { display: flex; flex-wrap: wrap; gap: 12px; font-size: 14px; color: #555; }
    .summary { margin-top: 10px; display: flex; flex-wrap: wrap; gap: 10px; }
    .summary-item { padding: 4px 8px; border-radius: 4px; font-weight: 600; text-transform: uppercase; }
    .summary-item.passed { background: #d4edda; color: #155724; }
    .summary-item.failed { background: #f8d7da; color: #721c24; }
    .summary-item.skipped { background: #fff3cd; color: #856404; }
    .summary-item.broken { background: #f5c6cb; color: #721c24; }
    .step-card { background: #fff; border-radius: 8px; padding: 16px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .step-card header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .step-card .order { font-weight: 700; }
    .step-card .status { font-size: 12px; padding: 4px 6px; border-radius: 4px; background: #e2e3e5; }
    .step-card.status-passed .status { background: #d4edda; color: #155724; }
    .step-card.status-failed .status { background: #f8d7da; color: #721c24; }
    .step-card.status-skipped .status { background: #fff3cd; color: #856404; }
    .step-card.status-broken .status { background: #f5c6cb; color: #721c24; }
    .step-card .meta { gap: 8px; font-size: 13px; margin-bottom: 8px; }
    .step-card details { margin-top: 6px; }
    .step-card pre { background: #f1f3f5; padding: 8px; border-radius: 4px; overflow-x: auto; }
    .error { color: #c0392b; font-weight: 600; }
    .response-artifact-block, .response-artifact-inline {
      margin-top: 6px;
      font-size: 13px;
      background: #f8f9fa;
      border: 1px solid #dee2e6;
      border-radius: 6px;
      padding: 10px 12px;
    }
    .response-artifact-inline { display: block; margin-top: 6px; }
    .response-artifact-details { margin-top: 6px; }
    .response-artifact-details summary { cursor: pointer; font-weight: 600; }
    .response-artifact-block p,
    .response-artifact-inline p { margin: 4px 0; }
    .response-artifact-size { color: #495057; font-weight: 500; }
    .response-copy-button {
      margin-top: 8px;
      padding: 6px 12px;
      border: 1px solid #0d6efd;
      background: #0d6efd;
      color: #fff;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .response-copy-button:focus { outline: none; box-shadow: 0 0 0 2px rgba(13, 110, 253, 0.3); }
    .response-copy-notice { display: block; margin-top: 6px; font-size: 12px; color: #155724; min-height: 18px; }
    .steps-table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 8px; overflow: hidden; }
    .steps-table th, .steps-table td { padding: 8px 10px; border-bottom: 1px solid #dee2e6; text-align: left; vertical-align: top; }
    .steps-table tr.status-failed { background: #f8d7da; }
    .steps-table tr.status-passed { background: #d4edda; }
    .steps-table tr.status-skipped { background: #fff3cd; }
    .steps-table tr.status-broken { background: #f5c6cb; }
    .steps-table pre { margin: 0; }
    .empty { font-style: italic; color: #6c757d; }
  </style>
</head>
<body>
  <header>
    <h1>Сценарий автотестов: ${escapeHtml(scenarioName)}</h1>
    <div class="meta">
      <span>Пользователь: ${escapeHtml(userScope)}</span>
      <span>Начало: ${escapeHtml(startedIso || 'n/a')}</span>
      <span>Завершение: ${escapeHtml(finishedIso || 'n/a')}</span>
      <span>Общая длительность: ${formatDuration(totalDuration)}</span>
      <span>Шагов: ${total}</span>
    </div>
    <div class="summary">
      ${summaryItems || '<span class="summary-item">Нет шагов</span>'}
    </div>
  </header>
  ${content}
  <script>
    function copyTextToClipboard(text) {
      if (!text) return Promise.reject();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
      }
      return fallbackCopy(text);
    }
    function fallbackCopy(text) {
      return new Promise((resolve, reject) => {
        try {
          const textarea = document.createElement('textarea');
          textarea.value = text;
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.focus();
          textarea.select();
          const ok = document.execCommand('copy');
          document.body.removeChild(textarea);
          if (ok) resolve();
          else reject();
        } catch (err) {
          reject(err);
        }
      });
    }
    function showCopyNotice(container, text) {
      if (!container) return;
      let notice = container.querySelector('.response-copy-notice');
      if (!notice) {
        notice = document.createElement('span');
        notice.className = 'response-copy-notice';
        container.appendChild(notice);
      }
      notice.textContent = 'Путь скопирован: ' + text;
    }
    function copyResponseArtifact(event) {
      event.preventDefault();
      const button = event.currentTarget;
      if (!button) return false;
      const targetText = button.getAttribute('data-copy-path') || '';
      if (!targetText) return false;
      const noticeContainer =
        button.closest('.response-artifact-block') || button.closest('.response-artifact-inline');
      copyTextToClipboard(targetText)
        .then(() => showCopyNotice(noticeContainer, targetText))
        .catch(() => showCopyNotice(noticeContainer, targetText));
      return false;
    }
  </script>
</body>
</html>`;
}

function buildScenarioStatisticsHtml({ sessionName, runs, startedAt, finishedAt, userScope, sourceLabel }) {
  const totalRuns = runs.length;
  const counts = runs.reduce(
    (acc, run) => {
      const status = run.status || 'unknown';
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    },
    {}
  );
  const startedIso = startedAt ? new Date(startedAt).toISOString() : '';
  const finishedIso = finishedAt ? new Date(finishedAt).toISOString() : '';
  // Суммарная длительность всех сценариев за сессию.
  const sumDuration = runs.reduce((acc, run) => acc + (Number(run.durationMs) || 0), 0);
  const wallDuration = startedAt && finishedAt ? finishedAt - startedAt : 0;

  const summaryItems = STATUS_ORDER.map(status => {
    const count = counts[status] || 0;
    return `<span class="summary-item status-${status}">${status.toUpperCase()}: ${count}</span>`;
  }).join('');

  const rows = runs
    .map((run, index) => {
      const statusClass = `status-${run.status || 'unknown'}`;
      const startedLabel = run.startedAt ? new Date(run.startedAt).toISOString() : '';
      const exitCode = Number.isFinite(run.exitCode) ? String(run.exitCode) : '';
      // Ссылка на детальный HTML-отчёт, если он был сохранён.
      const reportUrl = run.htmlReportPath ? toFileUrl(run.htmlReportPath) : '';
      const reportCell = reportUrl
        ? `<a href="${escapeHtml(reportUrl)}" target="_blank" rel="noopener">Открыть</a>`
        : '';
      return `
        <tr class="${statusClass}">
          <td>#${index + 1}</td>
          <td>${escapeHtml(run.name || '')}</td>
          <td>${escapeHtml(run.file || '')}</td>
          <td>${escapeHtml(startedLabel)}</td>
          <td>${formatDuration(run.durationMs)}</td>
          <td>${escapeHtml((run.status || 'unknown').toUpperCase())}</td>
          <td>${escapeHtml(exitCode)}</td>
          <td>${reportCell}</td>
        </tr>
      `;
    })
    .join('\n');

  const tableContent = rows
    ? `
      <table class="runs-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Сценарий</th>
            <th>Файл</th>
            <th>Запуск (UTC)</th>
            <th>Длительность</th>
            <th>Статус</th>
            <th>Код</th>
            <th>Отчёт</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    `
    : '<p class="empty">Нет запусков для отображения.</p>';

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Статистика сценариев: ${escapeHtml(sessionName)}</title>
  <style>
    body { font-family: "Segoe UI", Tahoma, sans-serif; background: #f5f7fb; color: #212529; margin: 0; }
    header { background: #1f2937; color: #fff; padding: 24px 32px; }
    header h1 { margin: 0 0 8px; font-size: 24px; }
    header .meta { display: flex; flex-wrap: wrap; gap: 12px 24px; font-size: 13px; }
    header .meta span { opacity: 0.9; }
    .summary { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 16px; }
    .summary-item { background: #374151; padding: 6px 10px; border-radius: 14px; font-size: 12px; }
    .summary-item.status-passed { background: #198754; }
    .summary-item.status-failed { background: #dc3545; }
    .summary-item.status-skipped { background: #ffc107; color: #212529; }
    .summary-item.status-broken { background: #fd7e14; }
    main { padding: 24px 32px; }
    .runs-table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 8px; overflow: hidden; }
    .runs-table th, .runs-table td { padding: 8px 10px; border-bottom: 1px solid #dee2e6; text-align: left; vertical-align: top; }
    .runs-table tr.status-failed { background: #f8d7da; }
    .runs-table tr.status-passed { background: #d4edda; }
    .runs-table tr.status-skipped { background: #fff3cd; }
    .runs-table tr.status-broken { background: #f5c6cb; }
    .empty { font-style: italic; color: #6c757d; }
  </style>
</head>
<body>
  <header>
    <h1>Статистика сценариев: ${escapeHtml(sessionName)}</h1>
    <div class="meta">
      <span>Пользователь: ${escapeHtml(userScope)}</span>
      <span>Источник: ${escapeHtml(sourceLabel || 'n/a')}</span>
      <span>Начало: ${escapeHtml(startedIso || 'n/a')}</span>
      <span>Завершение: ${escapeHtml(finishedIso || 'n/a')}</span>
      <span>Длительность сессии: ${formatDuration(wallDuration)}</span>
      <span>Сумма длительностей: ${formatDuration(sumDuration)}</span>
      <span>Запусков: ${totalRuns}</span>
    </div>
    <div class="summary">
      ${summaryItems || '<span class="summary-item">Нет запусков</span>'}
    </div>
  </header>
  <main>
    ${tableContent}
  </main>
</body>
</html>`;
}

export function saveHtmlReport({
  scenarioName,
  entries,
  startedAt,
  finishedAt,
  userScope,
  globalScope = false,
}) {
  const settings = getSettings();
  const htmlCfg = settings?.logging?.htmlReport || {};
  const enabled = htmlCfg.enabled !== false;
  if (!enabled) return null;

  const includeDetails = htmlCfg.includeDetails !== false;
  const hierarchy = htmlCfg.hierarchy !== false;
  const scopeLabel = userScope || (globalScope ? 'all' : null);
  const sanitizedUser = sanitizeUserScope(scopeLabel);
  const now = finishedAt ? new Date(finishedAt) : new Date();
  const template = (htmlCfg.outputPath || DEFAULT_TEMPLATE).trim() || DEFAULT_TEMPLATE;

  const scenarioSegment = sanitizeScenarioName(scenarioName);
  const placeholders = {
    date: formatDate(now),
    time: formatTime(now),
    datetime: formatDateTimeStamp(now),
    date_time: formatDateTimeStamp(now),
    scenario: scenarioSegment,
    user: sanitizedUser,
    user_session: sanitizedUser,
  };

  const normalizedTemplate = template.replace(/\\/g, '/');
  const filledTemplate = fillTemplate(normalizedTemplate, placeholders);
  const baseDir = path.dirname(filledTemplate);
  let fileName = path.basename(filledTemplate);
  const templateLower = normalizedTemplate.toLowerCase();
  const templateUsesTime =
    templateLower.includes('{time}') ||
    templateLower.includes('{datetime}') ||
    templateLower.includes('{date_time}');
  if (!templateUsesTime) {
    fileName = fileName.replace(/(\.html?)$/i, `_${placeholders.time}$1`);
  }
  const relative = globalScope
    ? path.join(baseDir, fileName)
    : path.join(baseDir, sanitizedUser, fileName);
  const absolutePath = resolveFromRepo(relative);

  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });

  const html = buildHtml({
    scenarioName: scenarioName || 'Сценарий',
    entries,
    startedAt,
    finishedAt,
    userScope: sanitizedUser,
    includeDetails,
    hierarchy,
  });

  fs.writeFileSync(absolutePath, html, 'utf8');
  return absolutePath;
}

export function saveScenarioStatisticsReport({
  sessionName,
  runs,
  startedAt,
  finishedAt,
  userScope,
  sourceLabel,
  globalScope = false,
}) {
  const settings = getSettings();
  const htmlCfg = settings?.logging?.htmlReport || {};
  const statsCfg = settings?.logging?.htmlScenarioStatistics || {};
  const enabled = statsCfg.enabled !== undefined ? statsCfg.enabled : htmlCfg.enabled;
  if (!enabled) return null;

  // Отчет статистики сценариев за одну сессию запуска.
  const scopeLabel = userScope || (globalScope ? 'all' : null);
  const sanitizedUser = sanitizeUserScope(scopeLabel);
  const now = finishedAt ? new Date(finishedAt) : new Date();
  const template =
    (statsCfg.outputPath || 'reports/statistic_scenarios_{date}.html').trim() ||
    'reports/statistic_scenarios_{date}.html';
  const sessionSegment = sanitizeScenarioName(sessionName || 'session');
  const placeholders = {
    date: formatDate(now),
    time: formatTime(now),
    datetime: formatDateTimeStamp(now),
    date_time: formatDateTimeStamp(now),
    user: sanitizedUser,
    user_session: sanitizedUser,
    session: sessionSegment,
  };

  const normalizedTemplate = template.replace(/\\/g, '/');
  const filledTemplate = fillTemplate(normalizedTemplate, placeholders);
  const baseDir = path.dirname(filledTemplate);
  let fileName = path.basename(filledTemplate);
  const templateLower = normalizedTemplate.toLowerCase();
  const templateUsesTime =
    templateLower.includes('{time}') ||
    templateLower.includes('{datetime}') ||
    templateLower.includes('{date_time}');
  if (!templateUsesTime) {
    fileName = fileName.replace(/(\.html?)$/i, `_${placeholders.time}$1`);
  }
  const relative = globalScope
    ? path.join(baseDir, fileName)
    : path.join(baseDir, sanitizedUser, fileName);
  const absolutePath = resolveFromRepo(relative);

  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });

  const html = buildScenarioStatisticsHtml({
    sessionName: sessionName || 'Сессия',
    runs: Array.isArray(runs) ? runs : [],
    startedAt,
    finishedAt,
    userScope: sanitizedUser,
    sourceLabel,
  });

  fs.writeFileSync(absolutePath, html, 'utf8');
  return absolutePath;
}

export default saveHtmlReport;
