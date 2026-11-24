import { EndpointError } from 'sdk';

export default async function (input, ctx) {
  const tgUser = ctx.initData?.user || {
    id: input?.devUserId || 1001,
    first_name: input?.devName || 'Артём',
    username: input?.devUsername || 'Trubik1',
  };

  const isAdmin = Boolean(
    tgUser.username && tgUser.username.toLowerCase() === 'trubik1'
  );

  return {
    ok: true,
    user: {
      id: tgUser.id,
      first_name: tgUser.first_name,
      last_name: tgUser.last_name || null,
      username: tgUser.username || null,
      photo_url: tgUser.photo_url || `https://api.dicebear.com/7.x/notionists/svg?seed=${tgUser.first_name}&backgroundColor=18181b`,
      pair_id: null,
      created_at: new Date().toISOString(),
      is_admin: isAdmin,
    },
    pair: null,
    partner: null,
    isAdmin,
  };
}
