import { User, Pair, TodayQuestionResponse, StoreItem, ArchiveItem } from './types.js';

const API_BASE = '/api';

const isServerlessEnvironment = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  const hasTgServerless = Boolean((window as any).Telegram?.WebApp?.Serverless?.call);
  return !isLocal && hasTgServerless;
};

function callServerless<T = any>(endpoint: string, payload: Record<string, any> = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const sl = (window as any).Telegram?.WebApp?.Serverless;
    if (!sl?.call) {
      reject(new Error('Telegram Serverless SDK not available'));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`Serverless call timeout (${endpoint})`));
      }
    }, 8000);

    try {
      sl.call(endpoint, payload, (err: any, result: any) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) {
          reject(new Error(err.message || err.description || 'Serverless call failed'));
        } else {
          resolve(result as T);
        }
      });
    } catch (e) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(e);
      }
    }
  });
}

export const api = {
  async auth(params: {
    initData?: string;
    devUserId?: number;
    devName?: string;
    devUsername?: string;
  }): Promise<{ ok: boolean; user: User; pair: Pair | null; partner: User | null; isAdmin?: boolean; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('auth', params);
      }
      const res = await fetch(`${API_BASE}/auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch (e) {
      console.warn('API /auth failed:', e);
    }

    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    const userId = params.devUserId || tgUser?.id || 1001;
    const name = params.devName || tgUser?.first_name || 'Артём';
    const username = params.devUsername || tgUser?.username || 'Trubik1';

    const isTrubik = Boolean((username && username.toLowerCase() === 'trubik1') || userId === 1001);
    return {
      ok: true,
      user: {
        id: userId,
        first_name: name,
        last_name: tgUser?.last_name || null,
        username: username,
        photo_url: tgUser?.photo_url || `https://api.dicebear.com/7.x/notionists/svg?seed=${name}&backgroundColor=18181b`,
        pair_id: undefined,
        is_admin: isTrubik,
        created_at: new Date().toISOString(),
      },
      pair: null,
      partner: null,
      isAdmin: isTrubik,
    };
  },

  async createPair(userId: number, relationshipStartDate?: string): Promise<{
    ok: boolean;
    pair: Pair;
    inviteCode: string;
    botInviteLink: string;
    webAppInviteLink: string;
    error?: string;
  }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('pair', { action: 'create', userId, relationshipStartDate });
      }
      const res = await fetch(`${API_BASE}/pair/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, relationshipStartDate }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch (e) {
      console.warn('createPair failed:', e);
    }

    const code = 'PAIR' + String(userId).slice(-4);
    return {
      ok: true,
      pair: {
        id: 'pair_' + userId,
        user1_id: userId,
        user2_id: null,
        invite_code: code,
        status: 'pending',
        relationship_start_date: relationshipStartDate || null,
        days_together: 1,
        current_question_index: 1,
        created_at: new Date().toISOString(),
      },
      inviteCode: code,
      botInviteLink: `https://t.me/two_us_bot?start=pair_${code}`,
      webAppInviteLink: `https://t.me/two_us_bot/app?startapp=pair_${code}`,
    };
  },

  async getPairInfo(inviteCode: string, userId?: number): Promise<{
    ok: boolean;
    inviteCode?: string;
    relationshipStartDate?: string | null;
    inviter?: { id: number; first_name: string; photo_url?: string };
    error?: string;
  }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('pair', { action: 'info', inviteCode });
      }
      const res = await fetch(`${API_BASE}/pair/info/${inviteCode}${userId ? `?userId=${userId}` : ''}`);
      const data = await res.json();
      return data;
    } catch (e: any) {
      return {
        ok: false,
        error: e?.message || 'Пригласительный код не найден',
      };
    }
  },

  async joinPair(userId: number, inviteCode: string, relationshipStartDate?: string): Promise<{
    ok: boolean;
    pair?: Pair;
    partner?: User;
    error?: string;
  }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('pair', { action: 'join', userId, inviteCode, relationshipStartDate });
      }
      const res = await fetch(`${API_BASE}/pair/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, inviteCode, relationshipStartDate }),
      });
      const data = await res.json();
      return data;
    } catch (e: any) {
      return {
        ok: false,
        error: e?.message || 'Не удалось подключиться к паре',
      };
    }
  },

  async updateRelationshipDate(pairId: string, relationshipStartDate: string, userId?: number): Promise<{ ok: boolean; pair?: Pair; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('pair', { action: 'update_date', pairId, relationshipStartDate });
      }
      const res = await fetch(`${API_BASE}/pair/update-date`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, pairId, relationshipStartDate }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Не удалось обновить дату' };
  },

  async checkPairStatus(pairId: string, userId?: number): Promise<{ ok: boolean; isPaired?: boolean; status?: string; partner?: User; pair?: Pair }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('pair', { action: 'status', pairId });
      }
      const res = await fetch(`${API_BASE}/pair/status/${pairId}?userId=${userId || ''}`);
      if (res.ok) return res.json();
    } catch {}
    return { ok: false };
  },

  async unlinkPair(userId: number): Promise<{ ok: boolean }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('pair', { action: 'unlink', userId });
      }
      const res = await fetch(`${API_BASE}/pair/unlink`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: true };
  },

  async getTodayQuestion(userId: number): Promise<TodayQuestionResponse> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'today', userId });
      }
      const res = await fetch(`${API_BASE}/questions/today?userId=${userId}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch (e: any) {
      return {
        ok: false,
        error: e?.message || 'Не удалось загрузить вопрос дня',
      } as TodayQuestionResponse;
    }

    return {
      ok: false,
      error: 'Не удалось загрузить вопрос дня',
    } as TodayQuestionResponse;
  },

  async submitAnswer(
    userId: number,
    questionId: number,
    answerText: string
  ): Promise<{
    ok: boolean;
    myAnswer: string;
    partnerAnswered: boolean;
    isRevealed: boolean;
    partnerAnswer: string | null;
    error?: string;
  }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'answer', userId, questionId, answerText });
      }
      const res = await fetch(`${API_BASE}/questions/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, questionId, answerText }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch {}

    return {
      ok: false,
      myAnswer: answerText,
      partnerAnswered: false,
      isRevealed: false,
      partnerAnswer: null,
      error: 'Ошибка сохранения ответа',
    };
  },

  async nudgePartner(userId: number): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'nudge', userId });
      }
      const res = await fetch(`${API_BASE}/questions/nudge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Не удалось отправить напоминание' };
  },

  async getPackQuestion(
    userId: number,
    packId: string,
    orderNum?: number
  ): Promise<{
    ok: boolean;
    question?: any;
    totalInPack?: number;
    myAnswer?: string | null;
    partnerAnswered?: boolean;
    isRevealed?: boolean;
    partnerAnswer?: string | null;
    error?: string;
  }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'pack_question', userId, packId, orderNum });
      }
      const q = new URLSearchParams({ userId: String(userId) });
      if (orderNum) q.set('orderNum', String(orderNum));
      const res = await fetch(`${API_BASE}/questions/pack/${packId}?${q.toString()}`);
      return res.json();
    } catch {
      return { ok: false, error: 'Не удалось загрузить вопрос пака' };
    }
  },

  async triggerMarathon(userId: number): Promise<{ ok: boolean; message: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'marathon', userId });
      }
      const res = await fetch(`${API_BASE}/questions/marathon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, message: 'Ошибка активации марафона' };
  },

  async submitCustomQuestion(
    userId: number,
    questionText: string
  ): Promise<{ ok: boolean; message: string; scheduledFor?: string | null; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'custom', userId, questionText });
      }
      const res = await fetch(`${API_BASE}/questions/custom`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, questionText }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, message: 'Ошибка отправки вопроса' };
  },

  async rateQuestion(
    userId: number,
    questionId: number,
    rating: number
  ): Promise<{ ok: boolean; rating?: number; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'rate', userId, questionId, rating });
      }
      const res = await fetch(`${API_BASE}/questions/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, questionId, rating }),
      });
      return res.json();
    } catch {
      return { ok: false, error: 'Не удалось сохранить оценку' };
    }
  },

  async getArchive(
    userId: number,
    search: string = '',
    pack: string = 'all'
  ): Promise<{ ok: boolean; items: ArchiveItem[]; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'archive', userId, q: search, pack });
      }
      const query = new URLSearchParams({
        userId: String(userId),
        q: search,
        pack: pack,
      });
      const res = await fetch(`${API_BASE}/questions/archive?${query.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch {}

    return { ok: true, items: [] };
  },

  async getStoreItems(userId?: number): Promise<{ ok: boolean; items: StoreItem[]; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('store', { action: 'items', userId });
      }
      const res = await fetch(`${API_BASE}/store/items?userId=${userId || 1001}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch {}

    return { ok: false, items: [] };
  },

  async createInvoice(
    userId: number,
    itemId: string,
    itemType: string
  ): Promise<{ ok: boolean; invoiceLink?: string; starsAmount?: number; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('store', { action: 'create_invoice', userId, itemId, itemType });
      }
      const res = await fetch(`${API_BASE}/store/create-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, itemId, itemType }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Не удалось создать счёт Telegram Stars' };
  },

  async mockPurchase(
    userId: number,
    itemId: string,
    itemType: string
  ): Promise<{ ok: boolean; success?: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('store', { action: 'purchase', userId, itemId, itemType });
      }
      const res = await fetch(`${API_BASE}/store/mock-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, itemId, itemType }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка активации' };
  },

  // Admin Methods (Only for @Trubik1)
  async adminGetStats(userId: number): Promise<{ ok: boolean; stats?: any; analytics?: any; pairs?: any[]; users?: any[]; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'stats', userId });
      }
      const res = await fetch(`${API_BASE}/admin/stats?userId=${userId}`);
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка доступа к админ-панели' };
  },

  async adminSetQuestion(userId: number, pairId: string, questionIndex: number): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'set_question', userId, pairId, questionIndex });
      }
      const res = await fetch(`${API_BASE}/admin/set-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, pairId, questionIndex }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка смены вопроса' };
  },

  async adminResetAnswers(userId: number, pairId: string, questionId?: number, targetUserId?: number): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'reset_answers', userId, pairId, questionId, targetUserId });
      }
      const res = await fetch(`${API_BASE}/admin/reset-answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, pairId, questionId, targetUserId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка сброса ответов' };
  },

  async adminForceReveal(userId: number, pairId: string, questionId: number): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'force_reveal', userId, pairId, questionId });
      }
      const res = await fetch(`${API_BASE}/admin/force-reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, pairId, questionId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка раскрытия ответов' };
  },

  async adminUnlockAllPacks(userId: number, pairId: string): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'unlock_all_packs', userId, pairId });
      }
      const res = await fetch(`${API_BASE}/admin/unlock-all-packs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, pairId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка разблокировки паков' };
  },

  async adminResetPair(userId: number, pairId: string): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'reset_pair', userId, pairId });
      }
      const res = await fetch(`${API_BASE}/admin/reset-pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, pairId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка расформирования пары' };
  },

  async adminTestEffect(userId: number): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'test_effect', userId });
      }
      const res = await fetch(`${API_BASE}/admin/test-effect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка отправки тестового эффекта' };
  },

  async toggleNotifications(userId: number, enabled: boolean): Promise<{ ok: boolean; notifications_enabled?: boolean; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('auth', { action: 'toggle_notifications', userId, enabled });
      }
      const res = await fetch(`${API_BASE}/auth/notifications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, enabled }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Не удалось обновить настройки уведомлений' };
  },

  async recoverStreak(userId: number): Promise<{ ok: boolean; streak?: number; recoveriesLeft?: number; frozenDays?: string[]; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'recover_streak', userId });
      }
      const res = await fetch(`${API_BASE}/questions/recover-streak`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      return res.json();
    } catch {}
    return { ok: false, error: 'Не удалось восстановить серию' };
  },

  async deleteAccount(userId: number): Promise<{ ok: boolean; deleted?: boolean; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('auth', { action: 'delete_account', userId });
      }
      const res = await fetch(`${API_BASE}/auth/delete-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Не удалось удалить аккаунт' };
  },

  async reactToAnswer(userId: number, questionId: number, reaction: string): Promise<{ ok: boolean; reaction?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'react', userId, questionId, reaction });
      }
      const res = await fetch(`${API_BASE}/questions/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, questionId, reaction }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Не удалось отправить реакцию' };
  },

  async spinPack(userId: number, packId: string): Promise<{
    ok: boolean;
    isDemo?: boolean;
    alreadySpun?: boolean;
    allCompleted?: boolean;
    question?: any;
    reelItems?: Array<{ id: number; question_text: string; order_num: number }>;
    error?: string;
  }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('questions', { action: 'pack_spin', userId, packId });
      }
      const res = await fetch(`${API_BASE}/questions/pack-spin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, packId }),
      });
      return res.json();
    } catch {
      return { ok: false, error: 'Не удалось запустить рулетку пака' };
    }
  },

  async adminSendDailyReminders(userId: number): Promise<{ ok: boolean; sentCount?: number; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'send_daily_reminders', userId });
      }
      const res = await fetch(`${API_BASE}/admin/send-daily-reminders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка рассылки напоминаний' };
  },

  async adminListQuestions(userId: number): Promise<{ ok: boolean; packs?: any[]; questions?: any[]; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'list_questions', userId });
      }
      const res = await fetch(`${API_BASE}/admin/questions?userId=${userId}`);
      return res.json();
    } catch {
      return { ok: false, error: 'Не удалось загрузить вопросы' };
    }
  },

  async adminCreateQuestion(userId: number, packId: string, questionText: string): Promise<{ ok: boolean; question?: any; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'create_question', userId, packId, questionText });
      }
      const res = await fetch(`${API_BASE}/admin/create-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, packId, questionText }),
      });
      return res.json();
    } catch {
      return { ok: false, error: 'Не удалось создать вопрос' };
    }
  },

  async adminUpdateQuestion(userId: number, questionId: number, questionText: string): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'update_question', userId, questionId, questionText });
      }
      const res = await fetch(`${API_BASE}/admin/update-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, questionId, questionText }),
      });
      return res.json();
    } catch {
      return { ok: false, error: 'Не удалось обновить вопрос' };
    }
  },

  async adminDeleteQuestion(userId: number, questionId: number): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
      if (isServerlessEnvironment()) {
        return await callServerless('admin', { action: 'delete_question', userId, questionId });
      }
      const res = await fetch(`${API_BASE}/admin/delete-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, questionId }),
      });
      return res.json();
    } catch {
      return { ok: false, error: 'Не удалось удалить вопрос' };
    }
  },
};
