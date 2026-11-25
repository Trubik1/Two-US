import { api, EndpointError } from 'sdk';
import { db, eq } from 'sdk/db';
import { users, pairs, purchases } from '../schema.js';
import { STORE_ITEMS_CONFIG } from '../lib/storeConfig.js';
import { randomId } from '../lib/helpers.js';

export default async function (input, ctx) {
  const action = input?.action || 'items';
  const callerId = ctx.initData?.user?.id || input?.userId;

  if (action === 'items') {
    const purchasedIds = new Set();

    if (callerId) {
      const user = await db.select().from(users).where(eq(users.id, Number(callerId))).get();
      if (user && user.pair_id) {
        const rows = await db.select().from(purchases).where(eq(purchases.pair_id, user.pair_id)).all();
        for (const r of rows) {
          if (r.item_type === 'pack' && r.item_id) {
            purchasedIds.add(r.item_id);
          }
        }
      }
    }

    const items = STORE_ITEMS_CONFIG.map((item) => ({
      ...item,
      isPurchased: item.itemType === 'pack' ? purchasedIds.has(item.id) : false,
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

    const payload = JSON.stringify({
      userId: user.id,
      pairId: user.pair_id,
      itemType: itemType || itemConfig.itemType,
      itemId: itemConfig.id,
      starsAmount: itemConfig.starsAmount,
      nonce: randomId('inv'),
    });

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

  if (action === 'purchase') {
    const { itemId, itemType } = input || {};
    const itemConfig = STORE_ITEMS_CONFIG.find((i) => i.id === itemId);
    const amount = itemConfig ? itemConfig.starsAmount : 25;

    await db.insert(purchases).values({
      id: randomId('pur'),
      user_id: user.id,
      pair_id: user.pair_id,
      item_type: itemType || itemConfig?.itemType || 'pack',
      item_id: itemId,
      stars_amount: amount,
      telegram_charge_id: `manual_${Date.now()}`,
      created_at: new Date().toISOString(),
    }).run();

    if (itemType === 'marathon' || itemId === 'marathon') {
      const pair = await db.select().from(pairs).where(eq(pairs.id, user.pair_id)).get();
      if (pair) {
        await db.update(pairs)
          .set({ current_question_index: (pair.current_question_index || 1) + 1 })
          .where(eq(pairs.id, pair.id))
          .run();
      }
    }

    return {
      ok: true,
      success: true,
      message: `Покупка «${itemConfig?.title || itemId}» успешно активирована!`,
    };
  }

  throw new EndpointError('Unknown store action', { code: 'UNKNOWN_ACTION' });
}
