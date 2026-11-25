import { api } from 'sdk';

export default async function (query, ctx) {
  await api.answerPreCheckoutQuery({
    pre_checkout_query_id: query.id,
    ok: true,
  });
}
