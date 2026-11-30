import { api } from 'sdk';
import { db, eq } from 'sdk/db';
import { pairs } from '../schema.js';
import { STORE_ITEMS_CONFIG } from '../lib/storeConfig.js';

function parseInvoicePayload(raw = '') {
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      return { userId: parsed.userId, pairId: parsed.pairId, itemId: parsed.itemId };
    } catch {
      return {};
    }
  }
  const [userId, pairId, itemId] = String(raw).split(':');
  return { userId, pairId, itemId };
}

export default async function (query, ctx) {
  const { pairId, itemId } = parseInvoicePayload(query.invoice_payload || '');
  const itemConfig = STORE_ITEMS_CONFIG.find((i) => i.id === itemId);
  const pair = pairId ? await db.select().from(pairs).where(eq(pairs.id, String(pairId))).get() : null;

  const isValid = Boolean(
    query.currency === 'XTR' &&
    itemConfig &&
    Number(query.total_amount) === Number(itemConfig.starsAmount) &&
    pair
  );

  await api.answerPreCheckoutQuery({
    pre_checkout_query_id: query.id,
    ok: isValid,
    ...(isValid ? {} : { error_message: 'Товар или пара не найдены. Попробуйте обновить приложение.' }),
  });
}
