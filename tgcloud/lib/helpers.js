import { api } from 'sdk';
export { escapeHtml, isValidDateStr, isAdminUser, ALLOWED_REACTIONS, toMoscowDateStr, getTomorrowMoscowDateStr, getMoscowHour, getShuffledOrderNums, computeStreak, computeStreakStatus } from './security.js';

export const APP_URL = 'https://app9127420400.tgcloud.ai';
export const BOT_USERNAME = 'two_us_bot';

export const EFFECTS = {
  HEART: '5159385139981059251',
  PARTY: '5046509860389126442',
  FIRE: '5104841245755180586',
};

export function calculateDaysTogether(pair) {
  const ref = pair?.relationship_start_date || pair?.created_at;
  if (!ref) return 1;
  const createdDate = new Date(ref);
  if (Number.isNaN(createdDate.getTime())) return 1;
  const diffTime = Math.abs(Date.now() - createdDate.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

export async function sendTelegramNotification(chatId, text, replyMarkup, effectId = EFFECTS.HEART) {
  if (!chatId) return null;
  try {
    const msg = await api.sendMessage({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      ...(effectId ? { message_effect_id: effectId } : {}),
    });
    return msg?.message_id ?? null;
  } catch (e) {
    if (effectId) {
      try {
        const msg = await api.sendMessage({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        });
        return msg?.message_id ?? null;
      } catch (e2) {
        console.warn('Telegram notification retry failed:', e2?.message || e2);
      }
    }
    console.warn('Telegram notification skipped/failed:', e?.message || e);
    return null;
  }
}

export async function deleteTelegramMessage(chatId, messageId) {
  if (!chatId || !messageId) return false;
  try {
    await api.deleteMessage({
      chat_id: chatId,
      message_id: Number(messageId),
    });
    return true;
  } catch (e) {
    console.warn('Telegram deleteMessage skipped/failed:', e?.message || e);
    return false;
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
