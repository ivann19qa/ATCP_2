function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats a step title so it can be used both as plain text (Allure, logs)
 * and as HTML (custom report). Supports **bold** markers.
 * @param {string} rawTitle
 * @returns {{ text: string, html: string }}
 */
export function formatStepTitle(rawTitle) {
  if (!rawTitle) return { text: '', html: '' };
  const title = String(rawTitle);
  if (!title.includes('**')) {
    const safe = escapeHtml(title);
    return { text: title, html: safe };
  }
  const regex = /\*\*(.+?)\*\*/gs;
  let lastIndex = 0;
  let htmlParts = [];
  let textParts = [];
  let match;
  while ((match = regex.exec(title)) !== null) {
    const before = title.slice(lastIndex, match.index);
    if (before) {
      htmlParts.push(escapeHtml(before));
      textParts.push(before);
    }
    const boldContent = match[1];
    htmlParts.push(`<strong>${escapeHtml(boldContent)}</strong>`);
    textParts.push(boldContent);
    lastIndex = regex.lastIndex;
  }
  const tail = title.slice(lastIndex);
  if (tail) {
    htmlParts.push(escapeHtml(tail));
    textParts.push(tail);
  }
  const html = htmlParts.join('');
  const text = textParts.join('');
  return { text, html };
}

