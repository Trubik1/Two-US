export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isValidDateStr(dateStr) {
  if (!dateStr) return true;
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(dateStr);
}

export function isAdminUser(tgUser) {
  if (!tgUser) return false;
  return Boolean(
    Number(tgUser.id) === 1211235294 &&
    tgUser.username &&
    tgUser.username.toLowerCase() === 'trubik1'
  );
}
