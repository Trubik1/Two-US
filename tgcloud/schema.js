import { table, integer, text, boolean, index, uniqueIndex } from 'sdk/db';

export const users = table('users', {
  id: integer('id').primaryKey(),
  first_name: text('first_name').notNull(),
  last_name: text('last_name'),
  username: text('username'),
  photo_url: text('photo_url'),
  pair_id: text('pair_id'),
  notifications_enabled: boolean('notifications_enabled').default(true),
  created_at: text('created_at').notNull(),
});

export const pairs = table('pairs', {
  id: text('id').primaryKey(),
  user1_id: integer('user1_id').notNull(),
  user2_id: integer('user2_id'),
  invite_code: text('invite_code').unique().notNull(),
  status: text('status').default('pending'),
  relationship_start_date: text('relationship_start_date'),
  days_together: integer('days_together').default(1),
  current_question_index: integer('current_question_index').default(1),
  last_auto_reminder_at: text('last_auto_reminder_at'),
  last_slot_reminder_key: text('last_slot_reminder_key'),
  created_at: text('created_at').notNull(),
}, (t) => ({
  inviteIdx: index('idx_pairs_invite').on(t.invite_code),
}));

export const questionPacks = table('question_packs', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  price_stars: integer('price_stars').default(0),
  icon: text('icon').notNull(),
  category: text('category').notNull(),
  badge: text('badge'),
  is_active: boolean('is_active').default(true),
});

export const questions = table('questions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  pack_id: text('pack_id').notNull(),
  question_text: text('question_text').notNull(),
  order_num: integer('order_num').notNull(),
}, (t) => ({
  packOrderIdx: index('idx_questions_pack_order').on(t.pack_id, t.order_num),
}));

export const answers = table('answers', {
  id: text('id').primaryKey(),
  pair_id: text('pair_id').notNull(),
  question_id: integer('question_id').notNull(),
  user_id: integer('user_id').notNull(),
  answer_text: text('answer_text').notNull(),
  reaction: text('reaction'),
  reaction_msg_id: integer('reaction_msg_id'),
  rating: integer('rating'),
  created_at: text('created_at').notNull(),
}, (t) => ({
  pairQIdx: index('idx_answers_pair_q').on(t.pair_id, t.question_id),
  pairUserIdx: index('idx_answers_pair_user').on(t.pair_id, t.user_id),
}));

export const packSpins = table('pack_spins', {
  id: text('id').primaryKey(),
  pair_id: text('pair_id').notNull(),
  pack_id: text('pack_id').notNull(),
  demo_question_id: integer('demo_question_id').notNull(),
  created_at: text('created_at').notNull(),
}, (t) => ({
  pairPackSpinIdx: index('idx_pack_spins_pair_pack').on(t.pair_id, t.pack_id),
}));

export const purchases = table('purchases', {
  id: text('id').primaryKey(),
  user_id: integer('user_id').notNull(),
  pair_id: text('pair_id').notNull(),
  item_type: text('item_type').notNull(),
  item_id: text('item_id'),
  stars_amount: integer('stars_amount').notNull(),
  telegram_charge_id: text('telegram_charge_id'),
  created_at: text('created_at').notNull(),
}, (t) => ({
  pairPurIdx: index('idx_purchases_pair').on(t.pair_id),
  chargeUniqueIdx: uniqueIndex('idx_purchases_charge_id').on(t.telegram_charge_id),
}));

export const customQuestions = table('custom_questions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  pair_id: text('pair_id').notNull(),
  creator_user_id: integer('creator_user_id').notNull(),
  question_text: text('question_text').notNull(),
  status: text('status').default('active'),
  scheduled_for: text('scheduled_for'),
  created_at: text('created_at').notNull(),
}, (t) => ({
  pairCustomIdx: index('idx_custom_q_pair').on(t.pair_id, t.status),
}));

export const streakRecoveries = table('streak_recoveries', {
  id: text('id').primaryKey(),
  pair_id: text('pair_id').notNull(),
  recovered_day: text('recovered_day').notNull(),
  month_key: text('month_key').notNull(),
  used_by_user_id: integer('used_by_user_id').notNull(),
  created_at: text('created_at').notNull(),
}, (t) => ({
  pairMonthIdx: index('idx_streak_recoveries_pair_month').on(t.pair_id, t.month_key),
}));
