import { User, Pair, TodayQuestionResponse, StoreItem, ArchiveItem } from './types.js';

const API_BASE = '/api';

export const api = {
  async auth(params: {
    initData?: string;
    devUserId?: number;
    devName?: string;
    devUsername?: string;
  }): Promise<{ ok: boolean; user: User; pair: Pair | null; partner: User | null; error?: string }> {
    try {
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
    const username = params.devUsername || tgUser?.username || 'artem_dev';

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
      const res = await fetch(`${API_BASE}/pair/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, relationshipStartDate }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch {}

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

  async getPairInfo(inviteCode: string): Promise<{
    ok: boolean;
    inviteCode?: string;
    relationshipStartDate?: string | null;
    inviter?: { id: number; first_name: string; photo_url?: string };
    error?: string;
  }> {
    try {
      const res = await fetch(`${API_BASE}/pair/info/${inviteCode}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch {}

    return {
      ok: false,
      error: 'Пригласительный код не найден',
    };
  },

  async joinPair(userId: number, inviteCode: string, relationshipStartDate?: string): Promise<{
    ok: boolean;
    pair?: Pair;
    partner?: User;
    error?: string;
  }> {
    try {
      const res = await fetch(`${API_BASE}/pair/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, inviteCode, relationshipStartDate }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch {}

    return {
      ok: false,
      error: 'Не удалось подключиться к паре',
    };
  },

  async updateRelationshipDate(pairId: string, relationshipStartDate: string): Promise<{ ok: boolean; pair?: Pair; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/pair/update-date`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairId, relationshipStartDate }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: true };
  },

  async checkPairStatus(pairId: string): Promise<{ ok: boolean; isPaired?: boolean; status?: string; partner?: User; pair?: Pair }> {
    try {
      const res = await fetch(`${API_BASE}/pair/status/${pairId}`);
      if (res.ok) return res.json();
    } catch {}
    return { ok: false };
  },

  async unlinkPair(userId: number): Promise<{ ok: boolean }> {
    try {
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
      const res = await fetch(`${API_BASE}/questions/today?userId=${userId}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch {}

    return {
      ok: true,
      question: {
        id: 1,
        pack_id: 'daily',
        question_text: 'Если бы мы могли прямо завтра сорваться в любую точку мира на 3 дня — куда бы мы поехали?',
        order_num: 1,
        pack_title: 'Вопрос дня',
      },
      myAnswer: null,
      partnerAnswered: false,
      isRevealed: false,
      partnerAnswer: null,
      pairIndex: 1,
      daysTogether: 1,
      totalAnswered: 0,
      partner: null,
    };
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
      ok: true,
      myAnswer: answerText,
      partnerAnswered: true,
      isRevealed: true,
      partnerAnswer: 'В Исландию смотреть северное сияние и сидеть в термальных источниках! 🇮🇸✨',
    };
  },

  async triggerMarathon(userId: number): Promise<{ ok: boolean; message: string; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/questions/marathon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: true, message: 'Марафон активирован!' };
  },

  async submitCustomQuestion(
    userId: number,
    questionText: string
  ): Promise<{ ok: boolean; message: string; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/questions/custom`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, questionText }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: true, message: 'Вопрос успешно сохранен' };
  },

  async getArchive(
    userId: number,
    search: string = '',
    pack: string = 'all'
  ): Promise<{ ok: boolean; items: ArchiveItem[]; error?: string }> {
    try {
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

    return {
      ok: true,
      items: [
        {
          id: 1,
          questionId: 1,
          questionText: 'Какой момент наших первых свиданий ты вспоминаешь чаще всего?',
          date: '2026-11-22',
          packTitle: 'Первые свидания',
          packCategory: 'memories',
          myAnswer: 'Как мы пили горячий шоколад под дождем и смеялись над промокшими кроссовками.',
          partnerAnswer: 'Твой взгляд, когда ты впервые взял меня за руку в парке.',
          partnerAnswered: true,
          isRevealed: true,
        },
        {
          id: 2,
          questionId: 2,
          questionText: 'Какая наша общая привычка кажется тебе самой милой?',
          date: '2026-11-21',
          packTitle: 'Вопрос дня',
          packCategory: 'daily',
          myAnswer: 'Обниматься по утрам ровно пять минут перед тем, как вставать.',
          partnerAnswer: 'Когда мы одновременно произносим одну и ту же фразу!',
          partnerAnswered: true,
          isRevealed: true,
        },
      ],
    };
  },

  async getStoreItems(userId?: number): Promise<{ ok: boolean; items: StoreItem[]; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/store/items?userId=${userId || 1001}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch {}

    return {
      ok: true,
      items: [
        {
          id: 'pack_spicy_1',
          title: '18+ и Близость',
          description: 'Откровенные вопросы для двоих, раскрывающие желания и фантазии.',
          price_stars: 25,
          icon: 'Flame',
          category: 'spicy',
          badge: 'HOT',
          question_count: 20,
          is_purchased: false,
        },
        {
          id: 'pack_future_1',
          title: 'Планы и Ценности',
          description: 'О будущем, деньгах, семье и том, как мы видим нашу совместную жизнь.',
          price_stars: 15,
          icon: 'HeartHandshake',
          category: 'psychology',
          badge: 'Важное',
          question_count: 15,
          is_purchased: false,
        },
        {
          id: 'pack_memories_1',
          title: 'Первые свидания',
          description: 'Вспомните, как всё начиналось, первые бабочки в животе и забавные моменты.',
          price_stars: 10,
          icon: 'History',
          category: 'memories',
          question_count: 15,
          is_purchased: true,
        },
        {
          id: 'pack_romance_1',
          title: 'Романтический вечер',
          description: 'Нежные и глубокие вопросы для свечей, вина и долгого разговора.',
          price_stars: 20,
          icon: 'Sparkles',
          category: 'romance',
          badge: 'Хит',
          question_count: 20,
          is_purchased: false,
        },
      ],
    };
  },

  async createInvoice(
    userId: number,
    itemId: string,
    itemType: string
  ): Promise<{ ok: boolean; invoiceLink?: string; starsAmount?: number; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/store/create-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, itemId, itemType }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: true, invoiceLink: `https://t.me/$mock_stars_invoice` };
  },

  async mockPurchase(
    userId: number,
    itemId: string,
    itemType: string
  ): Promise<{ ok: boolean; success?: boolean; message?: string; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/store/mock-purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, itemId, itemType }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: true, success: true, message: 'Успешно активировано!' };
  },

  // Admin Methods (Only for @Trubik1)
  async adminGetStats(userId: number): Promise<{ ok: boolean; stats?: any; pairs?: any[]; users?: any[]; error?: string }> {
    try {
      const res = await fetch(`${API_BASE}/admin/stats?userId=${userId}`);
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка доступа к админ-панели' };
  },

  async adminSetQuestion(userId: number, pairId: string, questionIndex: number): Promise<{ ok: boolean; message?: string; error?: string }> {
    try {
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
      const res = await fetch(`${API_BASE}/admin/reset-pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, pairId }),
      });
      if (res.ok) return res.json();
    } catch {}
    return { ok: false, error: 'Ошибка расформирования пары' };
  },
};
