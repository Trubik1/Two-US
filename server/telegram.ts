import crypto from 'node:crypto';
import { config } from './config.js';

export interface TelegramUserData {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
}

export function validateTelegramInitData(initDataString: string): { isValid: boolean; user?: TelegramUserData } {
  if (!initDataString) {
    return { isValid: false };
  }

  // Handle mock dev data ONLY in non-production development/test mode
  if (initDataString.startsWith('mock_')) {
    if (!config.isDev) {
      return { isValid: false };
    }
    try {
      const parts = initDataString.split('___');
      const userId = parseInt(parts[1] || '1001', 10);
      const name = parts[2] || (userId === 1001 ? 'Артём' : `Пользователь_${userId}`);
      const username = parts[3] || (userId === 1001 ? 'Trubik1' : `user_${userId}`);
      return {
        isValid: true,
        user: {
          id: userId,
          first_name: name,
          username: username,
          photo_url: `https://api.dicebear.com/7.x/notionists/svg?seed=${name}&backgroundColor=f8eff3`,
        },
      };
    } catch {
      return { isValid: false };
    }
  }

  // In production, bot token is mandatory to verify HMAC signature
  if (!config.telegramBotToken) {
    if (!config.isDev) {
      return { isValid: false };
    }
    try {
      const params = new URLSearchParams(initDataString);
      const userRaw = params.get('user');
      if (userRaw) {
        const user = JSON.parse(userRaw) as TelegramUserData;
        return { isValid: true, user };
      }
    } catch (e) {
      console.warn('Failed to parse dev initData without token', e);
    }
    return { isValid: false };
  }

  try {
    const params = new URLSearchParams(initDataString);
    const hash = params.get('hash');
    if (!hash) return { isValid: false };

    params.delete('hash');

    // Sort parameters alphabetically
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => `${key}=${val}`)
      .join('\n');

    // secret_key = HMAC_SHA256("WebAppData", botToken)
    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(config.telegramBotToken)
      .digest();

    // calculated_hash = HMAC_SHA256(secretKey, dataCheckString)
    const calculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    if (hash.length !== calculatedHash.length || !/^[0-9a-f]+$/.test(hash)) {
      return { isValid: false };
    }

    const hashBuf = Buffer.from(hash, 'hex');
    const calcBuf = Buffer.from(calculatedHash, 'hex');
    if (hashBuf.length !== calcBuf.length || !crypto.timingSafeEqual(hashBuf, calcBuf)) {
      return { isValid: false };
    }

    const authDate = Number(params.get('auth_date'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(authDate) || authDate <= 0 || nowSec - authDate > 86400 || authDate - nowSec > 300) {
      return { isValid: false };
    }

    const userRaw = params.get('user');
    const user = userRaw ? (JSON.parse(userRaw) as TelegramUserData) : undefined;
    return { isValid: true, user };
  } catch (err) {
    console.error('Error validating Telegram initData:', err);
    return { isValid: false };
  }
}

export async function createTelegramInvoiceLink(params: {
  title: string;
  description: string;
  payload: string;
  starsAmount: number;
}): Promise<{ ok: boolean; invoiceLink?: string; error?: string }> {
  // If in dev mode without bot token, simulate invoice link
  if (!config.telegramBotToken) {
    return {
      ok: true,
      invoiceLink: `https://t.me/$stars_invoice_mock?payload=${encodeURIComponent(params.payload)}`,
    };
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/createInvoiceLink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: params.title,
        description: params.description,
        payload: params.payload,
        currency: 'XTR', // Telegram Stars currency code
        prices: [{ label: params.title, amount: params.starsAmount }],
      }),
    });

    const data = (await response.json()) as { ok: boolean; result?: string; description?: string };
    if (data.ok && data.result) {
      return { ok: true, invoiceLink: data.result };
    } else {
      return { ok: false, error: data.description || 'Failed to create invoice link' };
    }
  } catch (err: any) {
    console.error('Failed to call createInvoiceLink:', err);
    return { ok: false, error: err.message };
  }
}

export async function sendTelegramNotification(
  chatId: number,
  text: string,
  replyMarkup?: any
): Promise<number | null> {
  if (!config.telegramBotToken) {
    console.log(`[Mock Telegram Push -> ${chatId}]: ${text}`);
    return null;
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      }),
    });
    const result = (await response.json()) as { ok?: boolean; result?: { message_id?: number } };
    return result.ok && result.result?.message_id ? result.result.message_id : null;
  } catch (err) {
    console.error(`Failed to send notification to ${chatId}:`, err);
    return null;
  }
}

export async function deleteTelegramMessage(chatId: number, messageId: number): Promise<boolean> {
  if (!config.telegramBotToken || !chatId || !messageId) return false;
  try {
    const response = await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/deleteMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
      }),
    });
    const result = (await response.json()) as { ok?: boolean };
    return Boolean(result.ok);
  } catch (err) {
    console.warn(`Failed to delete message ${messageId} in ${chatId}:`, err);
    return false;
  }
}
