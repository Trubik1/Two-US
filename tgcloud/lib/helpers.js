import { api } from 'sdk';

export const APP_URL = 'https://app9127420400.tgcloud.ai';
export const BOT_USERNAME = 'two_us_bot';

export function isAdminUser(tgUser) {
  if (!tgUser) return false;
  return Boolean(
    (tgUser.username && tgUser.username.toLowerCase() === 'trubik1') ||
    tgUser.id === 1001
  );
}

export function calculateDaysTogether(pair) {
  const ref = pair?.relationship_start_date || pair?.created_at;
  if (!ref) return 1;
  const createdDate = new Date(ref);
  if (Number.isNaN(createdDate.getTime())) return 1;
  const diffTime = Math.abs(Date.now() - createdDate.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

export async function sendTelegramNotification(chatId, text, replyMarkup) {
  if (!chatId) return;
  try {
    await api.sendMessage({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (e) {
    console.warn('Telegram notification skipped/failed:', e?.message || e);
  }
}

export function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function randomId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
