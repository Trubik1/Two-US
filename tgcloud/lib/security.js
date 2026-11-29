export const ALLOWED_REACTIONS = ['❤️', '😂', '🥺', '🔥'];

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

export function toMoscowDateStr(isoOrDate) {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

export function computeStreak(pairAnswers, userId, partnerId, nowMs = Date.now()) {
  if (!pairAnswers?.length || !userId || !partnerId) return 0;

  const byQuestion = new Map();
  for (const a of pairAnswers) {
    if (!byQuestion.has(a.question_id)) byQuestion.set(a.question_id, []);
    byQuestion.get(a.question_id).push(a);
  }

  const completedDays = new Set();
  for (const list of byQuestion.values()) {
    const u1 = list.find((a) => a.user_id === userId);
    const u2 = list.find((a) => a.user_id === partnerId);
    if (u1 && u2) {
      const latest = u1.created_at > u2.created_at ? u1.created_at : u2.created_at;
      const day = toMoscowDateStr(latest);
      if (day) completedDays.add(day);
    }
  }

  if (completedDays.size === 0) return 0;

  const today = toMoscowDateStr(nowMs);
  const yesterday = toMoscowDateStr(nowMs - 24 * 3600 * 1000);
  let cursorMs = completedDays.has(today) ? nowMs : completedDays.has(yesterday) ? nowMs - 24 * 3600 * 1000 : 0;
  if (!cursorMs) return 0;

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const dStr = toMoscowDateStr(cursorMs - i * 24 * 3600 * 1000);
    if (completedDays.has(dStr)) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}
