import { EndpointError } from 'sdk';

export default async function (input, ctx) {
  const tgUser = ctx.initData?.user || {
    id: input?.devUserId || 1001,
    first_name: input?.devName || 'Артём',
    username: input?.devUsername || 'artem_dev',
  };

  return {
    ok: true,
    user: {
      id: tgUser.id,
      first_name: tgUser.first_name,
      last_name: tgUser.last_name || null,
      username: tgUser.username || null,
      photo_url: tgUser.photo_url || `https://api.dicebear.com/7.x/notionists/svg?seed=${tgUser.first_name}&backgroundColor=18181b`,
      pair_id: 'pair_' + tgUser.id,
      created_at: new Date().toISOString(),
    },
    pair: {
      id: 'pair_' + tgUser.id,
      user1_id: tgUser.id,
      user2_id: 1002,
      invite_code: 'PAIR' + String(tgUser.id).slice(-4),
      days_together: 3,
      current_question_index: 1,
      created_at: new Date().toISOString(),
    },
    partner: {
      id: 1002,
      first_name: 'Алиса',
      username: 'alisa_love',
      photo_url: 'https://api.dicebear.com/7.x/notionists/svg?seed=Alisa&backgroundColor=18181b',
      pair_id: 'pair_' + tgUser.id,
      created_at: new Date().toISOString(),
    },
  };
}
