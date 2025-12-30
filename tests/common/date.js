//common\date.js

/**
 * Универсальное форматирование даты по шаблону.
 * Доступные маркеры:
 * YYYY — год
 * MM   — месяц (01–12)
 * DD   — день (01–31)
 * HH   — часы (00–23)
 * mm   — минуты (00–59)
 * ss   — секунды (00–59)
 *
 * Пример:
 *   format(new Date(), 'YYYY-MM-DD_HH-mm-ss')
 *   → '2025-10-13_21-14-38'
 */
export function format(date = new Date(), pattern = 'YYYY-MM-DD HH-mm-ss') {
  const yyyy = date.getFullYear();
  const MM = String(date.getMonth() + 1).padStart(2, '0');
  const DD = String(date.getDate()).padStart(2, '0');
  const HH = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');

  return pattern
    .replace('YYYY', yyyy)
    .replace('MM', MM)
    .replace('DD', DD)
    .replace('HH', HH)
    .replace('mm', mm)
    .replace('ss', ss);
}

/**
 * Формат для использования в логах (читаемо, но без запрещённых символов)
 * Пример: 2025-10-13_21-14-38
 */
export function formatForLog(date = new Date()) {
  return format(date, 'YYYY-MM-DD_HH-mm-ss');
}

/**
 * Формат для использования в именах файлов.
 * Полностью безопасен для Windows (без пробелов, двоеточий, точек и слешей).
 * Пример: 2025-10-13_21-14-38
 */
export function formatForFilename(date = new Date()) {
  return format(date, 'YYYY-MM-DD_HH-mm-ss');
}

/**
 * Набор предустановленных шаблонов для использования:
 *
 *   formats.short       → 2025-10-13
 *   formats.time        → 21-14-38
 *   formats.compact     → 20251013_211438
 *   formats.logDefault  → 2025-10-13_21-14-38
 */
export const formats = {
  short: 'YYYY-MM-DD',
  time: 'HH-mm-ss',
  compact: 'YYYYMMDD_HHmmss',
  logDefault: 'YYYY-MM-DD_HH-mm-ss'
};
