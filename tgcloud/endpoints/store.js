import { api, EndpointError } from 'sdk';
import { db, eq } from 'sdk/db';
import { users, pairs, purchases, packSpins } from '../schema.js';
import { STORE_ITEMS_CONFIG } from '../lib/storeConfig.js';
import { randomId } from '../lib/helpers.js';

export default async function (input, ctx) {
  const action = input?.action || 'items';
  const callerId = ctx.initData?.user?.id;

  if (action === 'items') {
    const purchasedIds = new Set();
    const spunPackIds = new Set();

    if (callerId) {
      const user = await db.select().from(users).where(eq(users.id, Number(callerId))).get();
      if (user && user.pair_id) {
        const rows = await db.select().from(purchases).where(eq(purchases.pair_id, user.pair_id)).all();
        for (const r of rows) {
          if (r.item_type === 'pack' && r.item_id) {
            purchasedIds.add(r.item_id);
          }
        }
        const spins = await db.select().from(packSpins).where(eq(packSpins.pair_id, user.pair_id)).all();
        for (const s of spins) {
          if (s.pack_id) spunPackIds.add(s.pack_id);
        }
      }
    }

    const items = STORE_ITEMS_CONFIG.map((item) => ({
      ...item,
      isPurchased: item.itemType === 'pack' ? purchasedIds.has(item.id) : false,
      hasSpunDemo: item.itemType === 'pack' ? spunPackIds.has(item.id) : false,
    }));

    return { ok: true, items };
  }

  if (!callerId) {
    throw new EndpointError('Unauthorized', { code: 'UNAUTHORIZED' });
  }
  const userId = Number(callerId);
  const user = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!user || !user.pair_id) {
    throw new EndpointError('Сначала подключите половинку', { code: 'NOT_PAIRED' });
  }

  if (action === 'create_invoice') {
    const { itemId, itemType } = input || {};
    const itemConfig = STORE_ITEMS_CONFIG.find((i) => i.id === itemId);
    if (!itemConfig) {
      throw new EndpointError('Товар не найден', { code: 'NOT_FOUND' });
    }

    // Keep payload under Telegram's strict 128-byte limit
    const payload = `${user.id}:${user.pair_id}:${itemConfig.id}`;

    const invoiceLink = await api.createInvoiceLink({
      title: itemConfig.title,
      description: itemConfig.description,
      payload,
      currency: 'XTR',
      prices: [{ label: itemConfig.title, amount: itemConfig.starsAmount }],
    });

    return {
      ok: true,
      invoiceLink,
      starsAmount: itemConfig.starsAmount,
    };
  }

  throw new EndpointError('Unknown store action', { code: 'UNKNOWN_ACTION' });
}
