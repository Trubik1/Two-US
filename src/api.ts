import { User, Pair, TodayQuestionResponse, StoreItem, ArchiveItem } from './types.js';

const API_BASE = '/api';

export const api = {
  async auth(params: {
    initData?: string;
    devUserId?: number;
    devName?: string;
    devUsername?: string;
  }): Promise<{ ok: boolean; user: User; pair: Pair | null; partner: User | null; error?: string }> {
    const res = await fetch(`${API_BASE}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return res.json();
  },

  async createPair(userId: number): Promise<{
    ok: boolean;
    pair: Pair;
    inviteCode: string;
    botInviteLink: string;
    webAppInviteLink: string;
    error?: string;
  }> {
    const res = await fetch(`${API_BASE}/pair/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return res.json();
  },

  async joinPair(userId: number, inviteCode: string): Promise<{
    ok: boolean;
    pair?: Pair;
    partner?: User;
    error?: string;
  }> {
    const res = await fetch(`${API_BASE}/pair/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, inviteCode }),
    });
    return res.json();
  },

  async unlinkPair(userId: number): Promise<{ ok: boolean }> {
    const res = await fetch(`${API_BASE}/pair/unlink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return res.json();
  },

  async getTodayQuestion(userId: number): Promise<TodayQuestionResponse> {
    const res = await fetch(`${API_BASE}/questions/today?userId=${userId}`);
    return res.json();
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
    const res = await fetch(`${API_BASE}/questions/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, questionId, answerText }),
    });
    return res.json();
  },

  async triggerMarathon(userId: number): Promise<{ ok: boolean; message: string; error?: string }> {
    const res = await fetch(`${API_BASE}/questions/marathon`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return res.json();
  },

  async submitCustomQuestion(
    userId: number,
    questionText: string
  ): Promise<{ ok: boolean; message: string; error?: string }> {
    const res = await fetch(`${API_BASE}/questions/custom`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, questionText }),
    });
    return res.json();
  },

  async getArchive(
    userId: number,
    search: string = '',
    pack: string = 'all'
  ): Promise<{ ok: boolean; items: ArchiveItem[]; error?: string }> {
    const query = new URLSearchParams({
      userId: String(userId),
      q: search,
      pack: pack,
    });
    const res = await fetch(`${API_BASE}/questions/archive?${query.toString()}`);
    return res.json();
  },

  async getStoreItems(userId: number): Promise<{ ok: boolean; items: StoreItem[]; error?: string }> {
    const res = await fetch(`${API_BASE}/store/items?userId=${userId}`);
    return res.json();
  },

  async createInvoice(
    userId: number,
    itemId: string,
    itemType: string
  ): Promise<{ ok: boolean; invoiceLink?: string; starsAmount?: number; error?: string }> {
    const res = await fetch(`${API_BASE}/store/create-invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, itemId, itemType }),
    });
    return res.json();
  },

  async mockPurchase(
    userId: number,
    itemId: string,
    itemType: string
  ): Promise<{ ok: boolean; success?: boolean; message?: string; error?: string }> {
    const res = await fetch(`${API_BASE}/store/mock-purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, itemId, itemType }),
    });
    return res.json();
  },
};
