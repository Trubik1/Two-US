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

export function computeStreak(pairAnswers, userId, partnerId, nowMs = Date.now(), recoveryDays = []) {
  return computeStreakStatus(pairAnswers, userId, partnerId, recoveryDays.map((d) => ({ recovered_day: d })), nowMs).streak;
}

export function computeStreakStatus(pairAnswers, userId, partnerId, recoveries = [], nowMs = Date.now()) {
  const today = toMoscowDateStr(nowMs);
  const currentMonthKey = today.slice(0, 7);
  const recoveriesUsedThisMonth = recoveries.filter((r) =>
    (r.month_key || String(r.recovered_day || '').slice(0, 7)) === currentMonthKey
  ).length;
  const recoveriesLeft = Math.max(0, 3 - recoveriesUsedThisMonth);

  if (!userId || !partnerId) {
    return { streak: 0, recoverableStreak: 0, missedDays: [], recoveriesLeft, frozenDays: [] };
  }

  const byQuestion = new Map();
  for (const a of (pairAnswers || [])) {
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

  const frozenSet = new Set(recoveries.map((r) => r.recovered_day).filter(Boolean));
  const activeDays = new Set([...completedDays, ...frozenSet]);

  if (activeDays.size === 0) {
    return { streak: 0, recoverableStreak: 0, missedDays: [], recoveriesLeft, frozenDays: Array.from(frozenSet) };
  }

  const yesterday = toMoscowDateStr(nowMs - 24 * 3600 * 1000);
  const cursorMs = activeDays.has(today) ? nowMs : activeDays.has(yesterday) ? nowMs - 24 * 3600 * 1000 : 0;

  if (cursorMs) {
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const dStr = toMoscowDateStr(cursorMs - i * 24 * 3600 * 1000);
      if (activeDays.has(dStr)) {
        streak += 1;
      } else {
        break;
      }
    }
    return {
      streak,
      recoverableStreak: 0,
      missedDays: [],
      recoveriesLeft,
      frozenDays: Array.from(frozenSet),
    };
  }

  // Streak is broken (neither today nor yesterday is active). Check if recoverable within remaining monthly freezes (max 3).
  const missedDays = [];
  let foundGapEndMs = 0;
  for (let gap = 1; gap <= recoveriesLeft; gap++) {
    const dayStr = toMoscowDateStr(nowMs - gap * 24 * 3600 * 1000);
    missedDays.push(dayStr);
    const nextDayStr = toMoscowDateStr(nowMs - (gap + 1) * 24 * 3600 * 1000);
    if (activeDays.has(nextDayStr)) {
      foundGapEndMs = nowMs - (gap + 1) * 24 * 3600 * 1000;
      break;
    }
  }

  if (!foundGapEndMs) {
    return {
      streak: 0,
      recoverableStreak: 0,
      missedDays: [],
      recoveriesLeft,
      frozenDays: Array.from(frozenSet),
    };
  }

  let priorStreak = 0;
  for (let i = 0; i < 365; i++) {
    const dStr = toMoscowDateStr(foundGapEndMs - i * 24 * 3600 * 1000);
    if (activeDays.has(dStr)) {
      priorStreak += 1;
    } else {
      break;
    }
  }

  return {
    streak: 0,
    recoverableStreak: priorStreak + missedDays.length,
    missedDays,
    recoveriesLeft,
    frozenDays: Array.from(frozenSet),
  };
}
