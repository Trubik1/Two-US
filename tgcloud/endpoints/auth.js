import { EndpointError } from 'sdk';
import { db, eq } from 'sdk/db';
import { users, pairs, answers, customQuestions, packSpins, purchases } from '../schema.js';
import { ensureSeeded } from '../lib/seed.js';
import { isAdminUser } from '../lib/helpers.js';

export default async function (input, ctx) {
  await ensureSeeded();

  const tgUser = ctx.initData?.user;
  if (!tgUser || !tgUser.id) {
    throw new EndpointError('Unauthorized: Telegram user data required', { code: 'UNAUTHORIZED' });
  }

  const userId = Number(tgUser.id);

  if (input?.action === 'toggle_notifications') {
    const enabled = Boolean(input?.enabled);
    await db.update(users)
      .set({ notifications_enabled: enabled })
      .where(eq(users.id, userId))
      .run();
    return { ok: true, notifications_enabled: enabled };
  }

  if (input?.action === 'delete_account') {
    const existingUser = await db.select().from(users).where(eq(users.id, userId)).get();
    if (existingUser?.pair_id) {
      const pair = await db.select().from(pairs).where(eq(pairs.id, existingUser.pair_id)).get();
      if (pair) {
        await db.delete(answers).where(eq(answers.pair_id, pair.id)).run();
        await db.delete(customQuestions).where(eq(customQuestions.pair_id, pair.id)).run();
        await db.delete(packSpins).where(eq(packSpins.pair_id, pair.id)).run();
        await db.delete(purchases).where(eq(purchases.pair_id, pair.id)).run();
        await db.update(users).set({ pair_id: null }).where(eq(users.pair_id, pair.id)).run();
        await db.delete(pairs).where(eq(pairs.id, pair.id)).run();
      }
    }
    await db.delete(answers).where(eq(answers.user_id, userId)).run();
    await db.delete(users).where(eq(users.id, userId)).run();
    return { ok: true, deleted: true };
  }
  const firstName = tgUser.first_name || 'Пользователь';
  const lastName = tgUser.last_name || null;
  const username = tgUser.username || null;
  const photoUrl = tgUser.photo_url || `https://api.dicebear.com/7.x/notionists/svg?seed=${encodeURIComponent(firstName)}&backgroundColor=18181b`;

  const existing = await db.select().from(users).where(eq(users.id, userId)).get();

  if (!existing) {
    await db.insert(users).values({
      id: userId,
      first_name: firstName,
      last_name: lastName,
      username,
      photo_url: photoUrl,
      pair_id: null,
      created_at: new Date().toISOString(),
    }).run();
  } else {
    await db.update(users)
      .set({
        first_name: firstName,
        last_name: lastName,
        username,
        ...(tgUser.photo_url ? { photo_url: tgUser.photo_url } : {}),
      })
      .where(eq(users.id, userId))
      .run();
  }

  const user = await db.select().from(users).where(eq(users.id, userId)).get();
  let pair = null;
  let partner = null;

  if (user && user.pair_id) {
    pair = await db.select().from(pairs).where(eq(pairs.id, user.pair_id)).get();
    if (pair) {
      const partnerId = pair.user1_id === user.id ? pair.user2_id : pair.user1_id;
      if (partnerId) {
        partner = await db.select().from(users).where(eq(users.id, partnerId)).get();
      }
    } else {
      await db.update(users).set({ pair_id: null }).where(eq(users.id, userId)).run();
      user.pair_id = null;
    }
  }

  const adminFlag = isAdminUser(tgUser);

  return {
    ok: true,
    user: {
      ...user,
      is_admin: adminFlag,
    },
    pair,
    partner,
    isAdmin: adminFlag,
    startParam: ctx.initData?.start_param || null,
  };
}
