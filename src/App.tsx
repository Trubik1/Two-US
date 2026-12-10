import React, { useState, useEffect, useCallback } from 'react';
import { User, Pair, Question, TodayQuestionResponse, StoreItem } from './types.js';
import { api } from './api.js';
import { tg } from './utils/telegram.js';
import { Header } from './components/Header.js';
import { BottomNav, NavTab } from './components/BottomNav.js';
import { DailyQuestionView } from './components/DailyQuestionView.js';
import { OnboardingView } from './components/OnboardingView.js';
import { StoreView } from './components/StoreView.js';
import { ArchiveView } from './components/ArchiveView.js';
import { PairInviteModal } from './components/PairInviteModal.js';
import { CustomQuestionModal } from './components/CustomQuestionModal.js';
import { SettingsModal } from './components/SettingsModal.js';
import { AdminPanelModal } from './components/AdminPanelModal.js';
import { StreakCelebrationModal } from './components/StreakCelebrationModal.js';
import { Avatar } from './components/Avatar.js';

import { formatRelationshipDuration } from './utils/date.js';
import { Calendar, Edit3, Check, Heart, Flame, MessageCircle, Lock, Sparkles } from 'lucide-react';

export const App: React.FC = () => {
  // User & Pair state
  const [user, setUser] = useState<User | null>(null);
  const [pair, setPair] = useState<Pair | null>(null);
  const [partner, setPartner] = useState<User | null>(null);
  const [authStartParam, setAuthStartParam] = useState<string | null>(null);

  // Tab & UI state
  const [currentTab, setCurrentTab] = useState<NavTab>('today');
  const [customToast, setCustomToast] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDark, setIsDark] = useState(false);

  const tabOrder: NavTab[] = ['today', 'archive', 'store', 'pair'];
  const activeTabIndex = Math.max(0, tabOrder.indexOf(currentTab));

  // Touch & Pointer Swipe Gesture Support (Works on Mobile Touch + Telegram Desktop Mouse)
  const touchStartX = React.useRef<number | null>(null);
  const touchStartY = React.useRef<number | null>(null);
  const touchLockedAxis = React.useRef<'x' | 'y' | null>(null);
  const sliderRef = React.useRef<HTMLDivElement | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const activePointerId = React.useRef<number | null>(null);

  const startDrag = (clientX: number, clientY: number, target: HTMLElement, pointerId?: number) => {
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.closest('input, textarea, select, .no-scrollbar')
    ) {
      return;
    }
    touchStartX.current = clientX;
    touchStartY.current = clientY;
    touchLockedAxis.current = null;
    activePointerId.current = pointerId ?? null;
  };

  const moveDrag = (clientX: number, clientY: number, currentTarget?: HTMLElement, pointerId?: number) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    let dx = clientX - touchStartX.current;
    const dy = clientY - touchStartY.current;

    if (!touchLockedAxis.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.1) {
        touchLockedAxis.current = 'x';
        setIsDragging(true);
        if (currentTarget && pointerId !== undefined) {
          try {
            currentTarget.setPointerCapture(pointerId);
          } catch {}
        }
      } else {
        touchLockedAxis.current = 'y';
        return;
      }
    }

    if (touchLockedAxis.current === 'x') {
      if ((activeTabIndex === 0 && dx > 0) || (activeTabIndex === tabOrder.length - 1 && dx < 0)) {
        dx *= 0.25;
      }
      setDragOffset(dx);
    }
  };

  const endDrag = (e?: React.PointerEvent) => {
    if (e && activePointerId.current !== null) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(activePointerId.current);
      } catch {}
    }
    if (touchLockedAxis.current === 'x') {
      const width = sliderRef.current?.clientWidth || window.innerWidth || 375;
      const threshold = Math.min(55, width * 0.14);
      if (dragOffset < -threshold && activeTabIndex < tabOrder.length - 1) {
        tg.haptic.selection();
        setCurrentTab(tabOrder[activeTabIndex + 1]);
      } else if (dragOffset > threshold && activeTabIndex > 0) {
        tg.haptic.selection();
        setCurrentTab(tabOrder[activeTabIndex - 1]);
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
    touchLockedAxis.current = null;
    activePointerId.current = null;
    setIsDragging(false);
    setDragOffset(0);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startDrag(e.clientX, e.clientY, e.target as HTMLElement, e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    moveDrag(e.clientX, e.clientY, e.currentTarget as HTMLElement, e.pointerId);
  };

  const viewportWidth = sliderRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 375);
  const dragProgress = isDragging ? Math.max(-0.98, Math.min(0.98, -dragOffset / viewportWidth)) : 0;
  const continuousTabIndex = Math.max(0, Math.min(tabOrder.length - 1, activeTabIndex + dragProgress));

  // Today question state
  const [todayData, setTodayData] = useState<TodayQuestionResponse | null>(null);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);

  // Modals state
  const [isPairModalOpen, setIsPairModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [isCustomQuestionOpen, setIsCustomQuestionOpen] = useState(false);
  const [isEditingDate, setIsEditingDate] = useState(false);
  const [startDateInput, setStartDateInput] = useState('');
  const [isSavingDate, setIsSavingDate] = useState(false);

  useEffect(() => {
    if (pair?.relationship_start_date) {
      setStartDateInput(pair.relationship_start_date);
    }
  }, [pair?.relationship_start_date]);

  // Initialize theme from TG or storage
  useEffect(() => {
    tg.ready();
    const prefersDark =
      window.Telegram?.WebApp?.colorScheme === 'dark' ||
      localStorage.getItem('theme') === 'dark';
    setIsDark(prefersDark);
    if (prefersDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
      }
      return next;
    });
  };

  // Auth & Load User with Fail-Safe Fallback
  const initAuth = useCallback(async (devUserId?: number, devName?: string) => {
    try {
      const initData = window.Telegram?.WebApp?.initData || '';
      const authRes = await api.auth({
        initData,
        devUserId,
        devName,
      });

      if (authRes && authRes.ok && authRes.user) {
        setUser(authRes.user);
        setPair(authRes.pair);
        setPartner(authRes.partner);
        if ((authRes as any).startParam) {
          setAuthStartParam((authRes as any).startParam);
        }

        if (!authRes.pair) {
          const pairRes = await api.createPair(authRes.user.id);
          if (pairRes && pairRes.ok && pairRes.pair) {
            setPair(pairRes.pair);
          }
        }
        setIsLoading(false);
        return;
      }
    } catch (err) {
      console.warn('Auth error, activating client fallback:', err);
    }

    // Fail-safe client fallback: never block user on spinner
    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    const fallbackUsername = tgUser?.username || 'Trubik1';
    const isTrubikAdmin = Boolean(
      (fallbackUsername && fallbackUsername.toLowerCase() === 'trubik1') ||
      (devUserId === 1001)
    );
    const fallbackUser: User = {
      id: devUserId || tgUser?.id || 1001,
      first_name: devName || tgUser?.first_name || 'Артём',
      last_name: tgUser?.last_name || null,
      username: fallbackUsername,
      photo_url: tgUser?.photo_url || `https://api.dicebear.com/7.x/notionists/svg?seed=${tgUser?.first_name || 'Artem'}&backgroundColor=18181b`,
      pair_id: undefined,
      is_admin: isTrubikAdmin,
      created_at: new Date().toISOString(),
    };
    setUser(fallbackUser);
    setPair(null);
    setPartner(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  // Load Today Question with Fail-Safe Fallback
  const loadTodayQuestion = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.getTodayQuestion(user.id);
      if (res && res.ok && res.question) {
        setTodayData(res);
        if (res.partner) {
          setPartner(res.partner);
        }
        return;
      }
    } catch (e) {
      console.warn('Remote loadTodayQuestion failed:', e);
    }

    // Default Question Data (only if we have no loaded data yet — never overwrite valid state on transient poll error)
    setTodayData((prev) =>
      prev ?? {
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
        partner: partner || null,
      }
    );
  }, [user, partner]);

  // Load Store Items with Fail-Safe Fallback
  const loadStoreItems = useCallback(async () => {
    try {
      const res = await api.getStoreItems(user?.id);
      if (res && res.ok && res.items && res.items.length > 0) {
        setStoreItems(res.items);
        return;
      }
    } catch (e) {
      console.warn('Remote loadStoreItems failed:', e);
    }

    setStoreItems([
      {
        id: 'spicy_18',
        itemType: 'pack',
        title: '18+ и близость',
        description: '30 откровенных тем: скрытые фантазии, триггеры влечения, чувственность и страсть.',
        starsAmount: 25,
        icon: 'Flame',
        badge: 'HOT',
        color: 'from-neutral-800 to-neutral-900',
        isPurchased: false,
      },
      {
        id: 'psychology_deep',
        itemType: 'pack',
        title: 'Психология и уязвимость',
        description: '25 глубоких тем: безопасная близость, триггеры, бережное примирение и снятие масок.',
        starsAmount: 25,
        icon: 'HeartHandshake',
        badge: 'Глубокое',
        color: 'from-neutral-800 to-neutral-900',
        isPurchased: false,
      },
      {
        id: 'future_values',
        itemType: 'pack',
        title: 'Планы и ценности',
        description: '25 тем о будущем: совместный бюджет, дом мечты, дети, карьера и жизненные ориентиры.',
        starsAmount: 15,
        icon: 'Compass',
        badge: 'Важное',
        color: 'from-neutral-800 to-neutral-900',
        isPurchased: false,
      },
      {
        id: 'memories_early',
        itemType: 'pack',
        title: 'Первые свидания',
        description: '20 тем ностальгии: первые бабочки в животе, тайные мысли тех дней и забавные неловкости.',
        starsAmount: 15,
        icon: 'History',
        badge: 'Ностальгия',
        color: 'from-neutral-800 to-neutral-900',
        isPurchased: false,
      },
      {
        id: 'fun_quirks',
        itemType: 'pack',
        title: 'Быт и юмор',
        description: '20 забавных тем: домашние мемы, смешные споры за одеяло, привычки и лёгкий смех.',
        starsAmount: 15,
        icon: 'Smile',
        badge: 'Юмор',
        color: 'from-neutral-800 to-neutral-900',
        isPurchased: false,
      },
    ]);
  }, [user?.id]);

  useEffect(() => {
    if (user?.pair_id) {
      loadTodayQuestion();
      loadStoreItems();
    }
  }, [user, loadTodayQuestion, loadStoreItems]);

  // Live poll partner answer every 5s until revealed, and every 10s when revealed on today tab (for reactions)
  useEffect(() => {
    if (!user?.pair_id || !pair?.user2_id) return;
    if (todayData?.isRevealed && currentTab !== 'today') return;
    const intervalMs = todayData?.isRevealed ? 10000 : 5000;
    const timer = setInterval(() => {
      loadTodayQuestion();
    }, intervalMs);

    const onFocus = () => loadTodayQuestion();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [user?.pair_id, pair?.user2_id, todayData?.isRevealed, currentTab, loadTodayQuestion]);

  // Auto-trigger Duolingo-style streak celebration once per day when revealed
  const [isStreakModalOpen, setIsStreakModalOpen] = useState(false);
  const [streakPreviewCount, setStreakPreviewCount] = useState<number | null>(null);
  useEffect(() => {
    const streak = todayData?.streak || 0;
    if (!todayData?.isRevealed || streak < 1) return;
    const todayMsk = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
    const seenKey = `${todayMsk}_${streak}`;
    if (localStorage.getItem('two_us_streak_seen') !== seenKey) {
      localStorage.setItem('two_us_streak_seen', seenKey);
      const t = window.setTimeout(() => setIsStreakModalOpen(true), 650);
      return () => window.clearTimeout(t);
    }
  }, [todayData?.isRevealed, todayData?.streak]);

  // Switch Dev User
  const handleSwitchUser = (newUserId: number, newName: string) => {
    initAuth(newUserId, newName);
  };

  // Submit Answer
  const handleAnswerSubmit = async (answerText: string) => {
    if (!user || !todayData?.question) return;
      const res = await api.submitAnswer(user.id, todayData.question.id, answerText);
    if (res.ok) {
      setTodayData((prev) =>
        prev
          ? {
              ...prev,
              myAnswer: res.myAnswer,
              partnerAnswered: res.partnerAnswered,
              isRevealed: res.isRevealed,
              partnerAnswer: res.partnerAnswer,
            }
          : null
      );
      await loadTodayQuestion();
    }
  };

  // Marathon Mode trigger
  const handleMarathonTrigger = async () => {
    if (!user) return;
    await api.triggerMarathon(user.id);
    await loadTodayQuestion();
  };

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#08080A]">
        <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-white animate-spin mb-4" />
        <p className="text-xs font-semibold tracking-wide text-neutral-400">
          Загрузка Two Us...
        </p>
      </div>
    );
  }

  const isPaired = Boolean(pair?.user2_id);

  return (
    <div className="h-[100dvh] flex flex-col bg-[#08080A] text-[#F5F5F7] relative overflow-hidden selection:bg-white/20 selection:text-white">
      {/* Ambient Radial Glass Lighting */}
      <div className="ambient-glow" />

      {/* Main Header */}
      <Header
        user={user}
        partner={partner}
        pair={pair}
        daysTogether={todayData?.daysTogether || 1}
        totalAnswered={todayData?.totalAnswered || 0}
        streak={todayData?.streak || 0}
        recoverableStreak={todayData?.recoverableStreak || 0}
        onOpenPairModal={() => setIsPairModalOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenStreak={() => setIsStreakModalOpen(true)}
        onRecoverStreak={async () => {
          const res = await api.recoverStreak(user.id);
          if (res.ok) await loadTodayQuestion();
        }}
      />

      {/* Content depending on pair connection and active tab */}
      <main className="flex-1 w-full flex flex-col relative z-10 min-h-0 overflow-hidden">
        {!isPaired ? (
          /* Screen 1: Waiting / Onboarding Screen if partner not joined yet */
          <div className="flex-1 overflow-y-auto no-scrollbar">
            <OnboardingView
              user={user}
              pair={pair}
              initialStartParam={authStartParam}
              onPairJoined={() => {
                initAuth(user.id, user.first_name);
              }}
            />
          </div>
        ) : (
          /* Horizontal Slider Track for Tab Pages */
          <div
            ref={sliderRef}
            className="w-full h-full overflow-hidden touch-pan-y select-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onDragStart={(e) => e.preventDefault()}
          >
            <div
              className="flex h-full w-[400%] will-change-transform"
              style={{
                transform: `translateX(calc(-${activeTabIndex * 25}% + ${dragOffset}px))`,
                transition: isDragging ? 'none' : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* Tab 0: Вопрос (Today) */}
              <div
                className="w-1/4 h-full overflow-y-auto overflow-x-hidden no-scrollbar flex-shrink-0 min-w-0"
                style={{
                  opacity: Math.max(0.45, 1 - Math.abs(continuousTabIndex - 0) * 0.45),
                  transform: `scale(${Math.max(0.95, 1 - Math.abs(continuousTabIndex - 0) * 0.04)})`,
                  transition: isDragging ? 'none' : 'opacity 340ms cubic-bezier(0.22, 1, 0.36, 1), transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {todayData?.question ? (
                  <DailyQuestionView
                    user={user}
                    partner={partner}
                    question={todayData.question}
                    myAnswer={todayData.myAnswer}
                    partnerAnswered={todayData.partnerAnswered}
                    partnerAnswer={todayData.partnerAnswer}
                    isRevealed={todayData.isRevealed}
                    partnerReaction={todayData.partnerReaction}
                    myReaction={todayData.myReaction}
                    myRating={todayData.myRating}
                    pendingCustomQuestion={todayData.pendingCustomQuestion}
                    streak={todayData.streak}
                    recoverableStreak={todayData.recoverableStreak}
                    missedDaysCount={todayData.missedDaysCount}
                    recoveriesLeft={todayData.recoveriesLeft}
                    pairIndex={todayData.pairIndex}
                    onAnswerSubmitted={handleAnswerSubmit}
                    onRecoverStreak={async () => {
                      const res = await api.recoverStreak(user.id);
                      if (res.ok) await loadTodayQuestion();
                    }}
                    onReact={async (reaction) => {
                      const res = await api.reactToAnswer(user.id, todayData.question.id, reaction);
                      if (res.ok) {
                        setTodayData((prev) => prev ? { ...prev, partnerReaction: reaction } : prev);
                      }
                    }}
                    onRateQuestion={async (rating) => {
                      const res = await api.rateQuestion(user.id, todayData.question.id, rating);
                      if (res.ok) {
                        setTodayData((prev) => prev ? { ...prev, myRating: rating } : prev);
                      }
                    }}
                    onTriggerMarathon={handleMarathonTrigger}
                    onOpenStore={() => setCurrentTab('store')}
                  />
                ) : (
                  <div className="flex items-center justify-center min-h-[300px]">
                    <div className="w-7 h-7 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  </div>
                )}
              </div>

              {/* Tab 1: История (Archive) */}
              <div
                className="w-1/4 h-full overflow-y-auto overflow-x-hidden no-scrollbar flex-shrink-0 min-w-0"
                style={{
                  opacity: Math.max(0.45, 1 - Math.abs(continuousTabIndex - 1) * 0.45),
                  transform: `scale(${Math.max(0.95, 1 - Math.abs(continuousTabIndex - 1) * 0.04)})`,
                  transition: isDragging ? 'none' : 'opacity 340ms cubic-bezier(0.22, 1, 0.36, 1), transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <ArchiveView
                  user={user}
                  partner={partner}
                  refreshKey={`${currentTab}_${todayData?.totalAnswered || 0}_${todayData?.isRevealed ? 1 : 0}_${todayData?.myAnswer || ''}`}
                />
              </div>

              {/* Tab 2: Темы (Store) */}
              <div
                className="w-1/4 h-full overflow-y-auto overflow-x-hidden no-scrollbar flex-shrink-0 min-w-0"
                style={{
                  opacity: Math.max(0.45, 1 - Math.abs(continuousTabIndex - 2) * 0.45),
                  transform: `scale(${Math.max(0.95, 1 - Math.abs(continuousTabIndex - 2) * 0.04)})`,
                  transition: isDragging ? 'none' : 'opacity 340ms cubic-bezier(0.22, 1, 0.36, 1), transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <StoreView
                  user={user}
                  partner={partner}
                  items={storeItems}
                  onRefresh={loadStoreItems}
                  onOpenCustomQuestion={() => setIsCustomQuestionOpen(true)}
                />
              </div>

              {/* Tab 3: Пара (Pair) */}
              <div
                className="w-1/4 h-full overflow-y-auto overflow-x-hidden no-scrollbar flex-shrink-0 min-w-0"
                style={{
                  opacity: Math.max(0.45, 1 - Math.abs(continuousTabIndex - 3) * 0.45),
                  transform: `scale(${Math.max(0.95, 1 - Math.abs(continuousTabIndex - 3) * 0.04)})`,
                  transition: isDragging ? 'none' : 'opacity 340ms cubic-bezier(0.22, 1, 0.36, 1), transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <div className="w-full max-w-lg mx-auto px-4 pt-3 pb-32">
                  <div className="liquid-glass p-6 sm:p-7 flex flex-col gap-4 shadow-xl">
                    <h2 className="text-xl font-semibold text-white tracking-tight">
                      Ваша пара
                    </h2>
                    <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-white/[0.04] border border-white/12 shadow-sm">
                      <div className="flex items-center shrink-0">
                        <Avatar
                          name={user.first_name}
                          photoUrl={user.photo_url}
                          size="lg"
                        />
                        <div className="w-7 h-7 -mx-1.5 z-10 rounded-full bg-rose-500/20 border border-rose-400/40 backdrop-blur-md flex items-center justify-center shadow-[0_0_16px_rgba(244,63,94,0.3)] shrink-0">
                          <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 animate-heartbeat-slow" />
                        </div>
                        <Avatar
                          name={partner?.first_name || 'Партнер'}
                          photoUrl={partner?.photo_url}
                          size="lg"
                        />
                      </div>
                      <div className="ml-1 min-w-0">
                        <div className="font-semibold text-sm text-white truncate">
                          {user.first_name} и {partner?.first_name || 'Партнер'}
                        </div>
                        <div className="text-xs text-neutral-300 font-medium mt-0.5">
                          {formatRelationshipDuration(pair?.relationship_start_date, todayData?.daysTogether || 1)}
                        </div>
                      </div>
                    </div>

                    {/* Anniversary / Relationship Date Card */}
                    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
                          <Calendar className="w-4 h-4 text-neutral-400" />
                          <span>Начало отношений</span>
                        </div>
                        <button
                          onClick={() => setIsEditingDate((v) => !v)}
                          className="text-xs text-neutral-400 hover:text-white flex items-center gap-1 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isEditingDate ? 'Отмена' : 'Изменить'}</span>
                        </button>
                      </div>

                      {isEditingDate ? (
                        (() => {
                          const todayParts = new Date().toISOString().split('T')[0].split('-');
                          const curParts = (startDateInput || new Date().toISOString().split('T')[0]).split('-');
                          const curY = Number(curParts[0]) || Number(todayParts[0]);
                          const curM = Number(curParts[1]) || 1;
                          const curD = Number(curParts[2]) || 1;
                          const maxY = Number(todayParts[0]);
                          const years = Array.from({ length: 30 }, (_, i) => maxY - i);
                          const months = [
                            'Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн',
                            'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек',
                          ];
                          const daysInMonth = new Date(curY, curM, 0).getDate();
                          const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
                          const updateDatePart = (y: number, m: number, d: number) => {
                            const clampedD = Math.min(d, new Date(y, m, 0).getDate());
                            const next = `${y}-${String(m).padStart(2, '0')}-${String(clampedD).padStart(2, '0')}`;
                            setStartDateInput(next);
                          };
                          return (
                            <div className="flex flex-col gap-2.5 pt-1">
                              <div className="grid grid-cols-3 gap-2">
                                <select
                                  value={curD}
                                  onChange={(e) => updateDatePart(curY, curM, Number(e.target.value))}
                                  className="bg-black/65 border border-white/18 rounded-xl px-2.5 py-2 text-xs text-white focus:border-white/45 outline-none"
                                  aria-label="День"
                                >
                                  {days.map((d) => (
                                    <option key={d} value={d} className="bg-[#111115] text-white">
                                      {d}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={curM}
                                  onChange={(e) => updateDatePart(curY, Number(e.target.value), curD)}
                                  className="bg-black/65 border border-white/18 rounded-xl px-2.5 py-2 text-xs text-white focus:border-white/45 outline-none"
                                  aria-label="Месяц"
                                >
                                  {months.map((label, idx) => (
                                    <option key={idx + 1} value={idx + 1} className="bg-[#111115] text-white">
                                      {label}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={curY}
                                  onChange={(e) => updateDatePart(Number(e.target.value), curM, curD)}
                                  className="bg-black/65 border border-white/18 rounded-xl px-2.5 py-2 text-xs text-white focus:border-white/45 outline-none"
                                  aria-label="Год"
                                >
                                  {years.map((y) => (
                                    <option key={y} value={y} className="bg-[#111115] text-white">
                                      {y}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <button
                                disabled={isSavingDate}
                                onClick={async () => {
                                  if (!pair) return;
                                  const dateToSave = `${curY}-${String(curM).padStart(2, '0')}-${String(Math.min(curD, daysInMonth)).padStart(2, '0')}`;
                                  setIsSavingDate(true);
                                  tg.haptic.impact('medium');
                                  try {
                                    await api.updateRelationshipDate(pair.id, dateToSave, user.id);
                                    setPair((prev) => (prev ? { ...prev, relationship_start_date: dateToSave } : null));
                                    setIsEditingDate(false);
                                    tg.haptic.notification('success');
                                  } finally {
                                    setIsSavingDate(false);
                                  }
                                }}
                                className="w-full py-2 bg-white text-black text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 hover:bg-neutral-200 transition-colors disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{isSavingDate ? 'Сохранение...' : 'Сохранить дату'}</span>
                              </button>
                            </div>
                          );
                        })()
                      ) : (
                        <div className="text-xs text-neutral-400">
                          {pair?.relationship_start_date ? (
                            <span>
                              {new Date(pair.relationship_start_date).toLocaleDateString('ru-RU', {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                              })}
                            </span>
                          ) : (
                            <span className="text-neutral-500 italic">Дата не указана (нажмите «Изменить»)</span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Couple Stats Grid */}
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => setIsStreakModalOpen(true)}
                        className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 hover:bg-white/[0.06] transition-colors flex flex-col items-center text-center gap-1"
                      >
                        <Flame className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                        <span className="text-base font-bold text-white leading-none">{todayData?.streak || 0}</span>
                        <span className="text-[10px] text-neutral-400">Серия дн.</span>
                      </button>
                      <button
                        onClick={() => setCurrentTab('archive')}
                        className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 hover:bg-white/[0.06] transition-colors flex flex-col items-center text-center gap-1"
                      >
                        <MessageCircle className="w-4 h-4 text-sky-300" strokeWidth={1.75} />
                        <span className="text-base font-bold text-white leading-none">{todayData?.totalAnswered || 0}</span>
                        <span className="text-[10px] text-neutral-400">Ответов</span>
                      </button>
                      <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col items-center text-center gap-1">
                        <Sparkles className="w-4 h-4 text-rose-300" strokeWidth={1.75} />
                        <span className="text-base font-bold text-white leading-none">{todayData?.daysTogether || 1}</span>
                        <span className="text-[10px] text-neutral-400">Дней вместе</span>
                      </div>
                    </div>

                    {/* Next Relationship Milestone */}
                    {(() => {
                      const days = todayData?.daysTogether || 1;
                      const milestones = [
                        { target: 7, label: 'Первая неделя' },
                        { target: 30, label: '1 месяц вместе' },
                        { target: 50, label: '50 дней вместе' },
                        { target: 100, label: '100 дней вместе' },
                        { target: 180, label: 'Полгода вместе' },
                        { target: 365, label: '1 год вместе' },
                        { target: 500, label: '500 дней вместе' },
                        { target: 730, label: '2 года вместе' },
                        { target: 1000, label: '1000 дней вместе' },
                      ];
                      const next = milestones.find((m) => m.target > days) || {
                        target: Math.ceil((days + 1) / 365) * 365,
                        label: `${Math.ceil((days + 1) / 365)} г. вместе`,
                      };
                      const left = next.target - days;
                      const pct = Math.min(100, Math.round((days / next.target) * 100));
                      return (
                        <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col gap-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-neutral-200">🎯 {next.label}</span>
                            <span className="text-[11px] text-neutral-400">через {left} дн.</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-300 transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {/* Quick Couple Action */}
                    <button
                      onClick={() => {
                        tg.haptic.impact('light');
                        setIsCustomQuestionOpen(true);
                      }}
                      className="w-full py-3 px-4 rounded-2xl bg-white/[0.06] hover:bg-white/[0.10] border border-white/14 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                      <span>Задать тайный вопрос для {partner?.first_name || 'партнёра'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating Bottom Navigation */}
      {isPaired && (
        <BottomNav
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          hasUnansweredToday={Boolean(todayData && !todayData.myAnswer)}
          continuousIndex={continuousTabIndex}
          isDragging={isDragging}
        />
      )}

      {/* Modals */}
      <PairInviteModal
        isOpen={isPairModalOpen}
        onClose={() => setIsPairModalOpen(false)}
        user={user}
        pair={pair}
        partner={partner}
        onPairUpdated={() => initAuth(user.id, user.first_name)}
      />

      <CustomQuestionModal
        isOpen={isCustomQuestionOpen}
        onClose={() => setIsCustomQuestionOpen(false)}
        user={user}
        onQuestionSent={(msg) => {
          loadTodayQuestion();
          setCurrentTab('today');
          if (msg) {
            setCustomToast(msg);
            setTimeout(() => setCustomToast(null), 4000);
          }
        }}
      />

      {customToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] liquid-glass px-4 py-3 border border-amber-400/30 bg-black/85 text-xs font-medium text-amber-100 text-center shadow-2xl animate-fadeIn">
          {customToast}
        </div>
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
        pair={pair}
        partner={partner}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onToggleNotifications={async (enabled) => {
          const res = await api.toggleNotifications(user.id, enabled);
          if (res.ok) {
            setUser((prev) => prev ? { ...prev, notifications_enabled: enabled } : prev);
          }
        }}
        onResetPair={() => initAuth(user.id, user.first_name)}
        onOpenAdmin={() => setIsAdminPanelOpen(true)}
      />

      {user && (
        <AdminPanelModal
          isOpen={isAdminPanelOpen}
          onClose={() => setIsAdminPanelOpen(false)}
          user={user}
          pair={pair}
          partner={partner}
          activeQuestionId={todayData?.question?.id}
          onTestStreakAnimation={() => {
            setStreakPreviewCount(Math.max(1, todayData?.streak || 3));
            setIsStreakModalOpen(true);
          }}
          onRefreshData={() => {
            initAuth(user.id, user.first_name);
            loadTodayQuestion();
            loadStoreItems();
          }}
        />
      )}

      <StreakCelebrationModal
        isOpen={isStreakModalOpen}
        onClose={() => {
          setIsStreakModalOpen(false);
          setStreakPreviewCount(null);
        }}
        streak={streakPreviewCount ?? (todayData?.streak || 0)}
        partnerName={partner?.first_name}
      />
    </div>
  );
};
export default App;
