import fs from 'fs';
import path from 'path';
import { resolveFromRepo } from '../lib/common/env.js';
import { getSettings } from '../tests/common/settings.js';

const DEFAULT_TEMPLATE = 'reports/test_report_{date}.html';
const STATUS_ORDER = ['passed', 'failed', 'skipped', 'broken'];

function sanitizeUserScope(value) {
  const raw = String(value || process.env.AUTO_USER_KEY || 'session').trim().toLowerCase();
  const cleaned = raw.replace(/[^a-z0-9._@-]+/g, '_').replace(/_+/g, '_');
  return cleaned || 'session';
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function formatTime(date) {
  return date.toISOString().slice(11, 16).replace(':', '-');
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
  if (milliseconds < 1000) return `${milliseconds} мс`;
  return `${(milliseconds / 1000).toFixed(2)} с`;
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
      const responseBlock = includeDetails ? buildDetailsBlock('Ответ', entry.response) : '';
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
            <span class="title">${escapeHtml(entry.title)}</span>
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
      const detailsCell = includeDetails
        ? `<td>${buildDetailsBlock('Запрос', entry.request)}${buildDetailsBlock('Ответ', entry.response)}</td>`
        : '';
      const errorCell = entry.errorMessage ? escapeHtml(entry.errorMessage) : '';
      const endpointLabel = entry.endpoint || 'n/a';
      const endpointCombined = entry.targetEndpoint
        ? `${endpointLabel} -> ${entry.targetEndpoint}`
        : endpointLabel;
      const controllerCell = entry.targetController ? escapeHtml(entry.targetController) : '';
      const pathCell = entry.targetPath ? escapeHtml(entry.targetPath) : '';
      const downloadCell = entry.downloadFile ? escapeHtml(entry.downloadFile) : '';
      return `
        <tr class="${statusClass}">
          <td>#${entry.order}</td>
          <td>${escapeHtml(entry.title)}</td>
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
    .step-card .meta { gap: 8px; font-size: 13px; margin-bottom: 8px; }
    .step-card details { margin-top: 6px; }
    .step-card pre { background: #f1f3f5; padding: 8px; border-radius: 4px; overflow-x: auto; }
    .error { color: #c0392b; font-weight: 600; }
    .steps-table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 8px; overflow: hidden; }
    .steps-table th, .steps-table td { padding: 8px 10px; border-bottom: 1px solid #dee2e6; text-align: left; vertical-align: top; }
    .steps-table tr.status-failed { background: #f8d7da; }
    .steps-table tr.status-passed { background: #d4edda; }
    .steps-table tr.status-skipped { background: #fff3cd; }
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
</body>
</html>`;
}

export function saveHtmlReport({ scenarioName, entries, startedAt, finishedAt, userScope }) {
  const settings = getSettings();
  const htmlCfg = settings?.logging?.htmlReport || {};
  if (!htmlCfg.enabled) return null;

  const includeDetails = htmlCfg.includeDetails !== false;
  const hierarchy = htmlCfg.hierarchy !== false;
  const sanitizedUser = sanitizeUserScope(userScope);
  const now = finishedAt ? new Date(finishedAt) : new Date();
  const template = (htmlCfg.outputPath || DEFAULT_TEMPLATE).trim() || DEFAULT_TEMPLATE;

  const placeholders = {
    date: formatDate(now),
    time: formatTime(now),
    datetime: formatDateTimeStamp(now),
    date_time: formatDateTimeStamp(now),
    scenario: (scenarioName || 'scenario').replace(/\s+/g, '_').toLowerCase(),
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
  const relative = path.join(baseDir, sanitizedUser, fileName);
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

export default saveHtmlReport;
