export interface User {
  id: number;
  first_name: string;
  last_name?: string | null;
  username?: string | null;
  photo_url?: string;
  pair_id?: string | null;
  is_admin?: boolean;
  notifications_enabled?: boolean;
  created_at?: string;
}

export interface Pair {
  id: string;
  user1_id: number;
  user2_id?: number | null;
  invite_code: string;
  status?: 'pending' | 'accepted';
  relationship_start_date?: string | null;
  days_together: number;
  current_question_index: number;
  created_at: string;
}

export interface Question {
  id: number;
  pack_id: string;
  pack_title: string;
  pack_icon?: string;
  question_text: string;
  order_num: number;
  is_custom?: boolean;
}

export interface TodayQuestionResponse {
  ok: boolean;
  question: Question;
  myAnswer: string | null;
  partnerAnswered: boolean;
  partnerAnswer: string | null;
  isRevealed: boolean;
  partnerReaction?: string | null;
  myReaction?: string | null;
  myRating?: number | null;
  pendingCustomQuestion?: {
    questionText: string;
    scheduledFor: string | null;
  } | null;
  streak?: number;
  recoverableStreak?: number;
  missedDaysCount?: number;
  recoveriesLeft?: number;
  frozenDays?: string[];
  daysTogether: number;
  totalAnswered: number;
  partner: User | null;
  pairIndex: number;
  error?: string;
}

export interface StoreItem {
  id: string;
  itemType: 'pack' | 'marathon' | 'custom_question';
  title: string;
  description: string;
  starsAmount: number;
  approxUsd?: string;
  icon: string;
  badge: string;
  color: string;
  isPurchased?: boolean;
  hasSpunDemo?: boolean;
}

export interface ArchiveItem {
  question_id: number;
  pack_id: string;
  pack_title: string;
  pack_icon: string;
  order_num?: number | null;
  question_text: string;
  my_answer: string | null;
  my_answer_date: string | null;
  partner_answer: string | null;
  partner_answer_date: string | null;
}
