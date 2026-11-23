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
import { DevToolbar } from './components/DevToolbar.js';
import { Avatar } from './components/Avatar.js';
import { StyleSwitcher, DesignStyle } from './components/StyleSwitcher.js';

export const App: React.FC = () => {
  // User & Pair state
  const [user, setUser] = useState<User | null>(null);
  const [pair, setPair] = useState<Pair | null>(null);
  const [partner, setPartner] = useState<User | null>(null);

  // Design Style state (5 variants)
  const [currentStyle, setCurrentStyle] = useState<DesignStyle>(() => {
    return (localStorage.getItem('couple-qa-style') as DesignStyle) || 'editorial';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-style', currentStyle);
    localStorage.setItem('couple-qa-style', currentStyle);
  }, [currentStyle]);

  // Tab & UI state
  const [currentTab, setCurrentTab] = useState<NavTab>('today');
  const [isLoading, setIsLoading] = useState(true);
  const [isDark, setIsDark] = useState(false);

  const tabOrder: NavTab[] = ['today', 'archive', 'store', 'pair'];
  const activeTabIndex = Math.max(0, tabOrder.indexOf(currentTab));

  // Touch Swipe Gesture Support
  const touchStartX = React.useRef<number | null>(null);
  const touchStartY = React.useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.closest('input') || target.closest('textarea')) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
      if (deltaX < 0 && activeTabIndex < tabOrder.length - 1) {
        tg.haptic.selection();
        setCurrentTab(tabOrder[activeTabIndex + 1]);
      } else if (deltaX > 0 && activeTabIndex > 0) {
        tg.haptic.selection();
        setCurrentTab(tabOrder[activeTabIndex - 1]);
      }
    }
  };

  // Today question state
  const [todayData, setTodayData] = useState<TodayQuestionResponse | null>(null);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);

  // Modals state
  const [isPairModalOpen, setIsPairModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCustomQuestionOpen, setIsCustomQuestionOpen] = useState(false);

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

  // Auth & Load User
  const initAuth = useCallback(async (devUserId?: number, devName?: string) => {
    setIsLoading(true);
    try {
      const initData = window.Telegram?.WebApp?.initData || '';
      const authRes = await api.auth({
        initData,
        devUserId,
        devName,
      });

      if (authRes.ok) {
        setUser(authRes.user);
        setPair(authRes.pair);
        setPartner(authRes.partner);

        // If user is in a pair, ensure pair row exists
        if (!authRes.pair) {
          // Auto create initial pair code for user
          const pairRes = await api.createPair(authRes.user.id);
          if (pairRes.ok) {
            setPair(pairRes.pair);
          }
        }
      }
    } catch (err) {
      console.error('Auth error:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  // Load Today Question
  const loadTodayQuestion = useCallback(async () => {
    if (!user || !user.pair_id) return;
    try {
      const res = await api.getTodayQuestion(user.id);
      if (res.ok) {
        setTodayData(res);
        if (res.partner) {
          setPartner(res.partner);
        }
      }
    } catch (e) {
      console.error('Failed to load today question', e);
    }
  }, [user]);

  // Load Store Items
  const loadStoreItems = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.getStoreItems(user.id);
      if (res.ok) {
        setStoreItems(res.items);
      }
    } catch (e) {
      console.error('Failed to load store items', e);
    }
  }, [user]);

  useEffect(() => {
    if (user?.pair_id) {
      loadTodayQuestion();
      loadStoreItems();
    }
  }, [user, loadTodayQuestion, loadStoreItems]);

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
    }
  };

  // Marathon Mode trigger
  const handleMarathonTrigger = async () => {
    if (!user) return;
    await api.triggerMarathon(user.id);
    await loadTodayQuestion();
  };

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 rounded-full border-4 border-rose-500 border-t-transparent animate-spin mb-4"></div>
        <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
          Загрузка «Двое: Вопрос Дня»...
        </p>
      </div>
    );
  }

  const isPaired = Boolean(pair?.user2_id);

  return (
    <div className="min-h-screen flex flex-col bg-[#08080A] text-[#F5F5F7] relative selection:bg-rose-500/20 selection:text-white">
      {/* Ambient Radial Glass Lighting */}
      <div className="ambient-glow" />

      {/* Dev Switcher Toolbar */}
      <DevToolbar
        currentUserId={user.id}
        onSwitchUser={handleSwitchUser}
        onMarathonTrigger={handleMarathonTrigger}
        onRefreshData={() => {
          loadTodayQuestion();
          loadStoreItems();
        }}
      />

      {/* Main Header */}
      <Header
        user={user}
        partner={partner}
        pair={pair}
        daysTogether={todayData?.daysTogether || 1}
        totalAnswered={todayData?.totalAnswered || 0}
        onOpenPairModal={() => setIsPairModalOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Content depending on pair connection and active tab */}
      <main className="flex-1 w-full flex flex-col relative z-10">
        {!isPaired ? (
          /* Screen 1: Waiting / Onboarding Screen if partner not joined yet */
          <OnboardingView
            user={user}
            pair={pair}
            onPairJoined={() => {
              initAuth(user.id, user.first_name);
            }}
          />
        ) : (
          /* Horizontal Slider Track for Tab Pages */
          <div
            className="w-full overflow-hidden pb-24"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <div
              className="flex items-start w-[400%] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                transform: `translateX(-${activeTabIndex * 25}%)`,
              }}
            >
              {/* Tab 0: Вопрос (Today) */}
              <div className="w-1/4 flex-shrink-0 min-w-0">
                {todayData?.question ? (
                  <DailyQuestionView
                    user={user}
                    partner={partner}
                    question={todayData.question}
                    myAnswer={todayData.myAnswer}
                    partnerAnswered={todayData.partnerAnswered}
                    partnerAnswer={todayData.partnerAnswer}
                    isRevealed={todayData.isRevealed}
                    pairIndex={todayData.pairIndex}
                    onAnswerSubmitted={handleAnswerSubmit}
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
              <div className="w-1/4 flex-shrink-0 min-w-0">
                <ArchiveView user={user} partner={partner} />
              </div>

              {/* Tab 2: Темы (Store) */}
              <div className="w-1/4 flex-shrink-0 min-w-0">
                <StoreView
                  user={user}
                  items={storeItems}
                  onRefresh={loadStoreItems}
                  onOpenCustomQuestion={() => setIsCustomQuestionOpen(true)}
                />
              </div>

              {/* Tab 3: Пара (Pair) */}
              <div className="w-1/4 flex-shrink-0 min-w-0">
                <div className="w-full max-w-lg mx-auto px-4 py-3">
                  <div className="liquid-glass p-6 sm:p-7 flex flex-col gap-4 shadow-xl">
                    <h2 className="text-xl font-semibold text-white tracking-tight">
                      Ваше пространство
                    </h2>
                    <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-white/[0.04] border border-white/12 shadow-sm">
                      <Avatar
                        name={user.first_name}
                        photoUrl={user.photo_url}
                        size="lg"
                      />
                      <Avatar
                        name={partner?.first_name || 'Партнер'}
                        photoUrl={partner?.photo_url}
                        size="lg"
                      />
                      <div className="ml-1">
                        <div className="font-semibold text-sm text-white">
                          {user.first_name} и {partner?.first_name || 'Партнер'}
                        </div>
                        <div className="text-xs text-neutral-300 font-medium mt-0.5">
                          {todayData?.daysTogether || 1} дн. вместе
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => setIsCustomQuestionOpen(true)}
                      className="apple-btn-glass w-full text-xs font-semibold gap-2 hover:bg-white/12"
                    >
                      <span>Задать тайный вопрос (20 Stars)</span>
                    </button>

                    <button
                      onClick={() => setIsPairModalOpen(true)}
                      className="w-full h-11 rounded-xl bg-white/[0.05] border border-white/12 text-neutral-200 text-xs font-semibold hover:text-white hover:bg-white/12 transition-colors shadow-sm"
                    >
                      <span>Ссылка и код подключения пары</span>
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
        onQuestionSent={() => {
          loadTodayQuestion();
          setCurrentTab('today');
        }}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
        pair={pair}
        partner={partner}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onResetPair={() => initAuth(user.id, user.first_name)}
      />
    </div>
  );
};
export default App;
