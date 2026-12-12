import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Shield,
  RotateCcw,
  Unlock,
  UserX,
  Check,
  AlertCircle,
  Users,
  Sliders,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  BellRing,
  BookOpen,
  Pencil,
  Trash2,
  Plus,
  Search,
} from 'lucide-react';
import { User, Pair } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { fireHeartsExplosion } from '../utils/confetti.js';
import { BlindRevealCard } from './BlindRevealCard.js';
import { GlassHeartRibbonAnimation } from './GlassHeartRibbonAnimation.js';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  pair: Pair | null;
  partner: User | null;
  activeQuestionId?: number;
  onRefreshData: () => void;
  onTestStreakAnimation?: () => void;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  user,
  pair,
  partner,
  activeQuestionId,
  onRefreshData,
  onTestStreakAnimation,
}) => {
  const [activeTab, setActiveTab] = useState<'controls' | 'directory' | 'questions'>('controls');
  const [stats, setStats] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [pairsList, setPairsList] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [questionsList, setQuestionsList] = useState<any[]>([]);
  const [packsList, setPacksList] = useState<any[]>([]);
  const [qPackFilter, setQPackFilter] = useState<string>('all');
  const [qSearch, setQSearch] = useState<string>('');
  const [qLoading, setQLoading] = useState<boolean>(false);
  const [editingQId, setEditingQId] = useState<number | null>(null);
  const [editingQText, setEditingQText] = useState<string>('');
  const [confirmDeleteQId, setConfirmDeleteQId] = useState<number | null>(null);
  const [showAddQ, setShowAddQ] = useState<boolean>(false);
  const [newQPackId, setNewQPackId] = useState<string>('daily_free');
  const [newQText, setNewQText] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [testReaction, setTestReaction] = useState<string | null>(null);
  const [logoReplayKey, setLogoReplayKey] = useState(0);
  const [targetQuestionIndex, setTargetQuestionIndex] = useState<number>(pair?.current_question_index || 1);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadStats();
      if (pair?.current_question_index) {
        setTargetQuestionIndex(pair.current_question_index);
      }
    }
  }, [isOpen, pair?.current_question_index]);

  const loadStats = async () => {
    try {
      const res = await api.adminGetStats(user.id);
      if (res.ok) {
        if (res.stats) setStats(res.stats);
        if (res.analytics) setAnalytics(res.analytics);
        if (res.pairs) setPairsList(res.pairs);
        if (res.users) setUsersList(res.users);
      }
    } catch {}
  };

  const loadQuestions = async () => {
    setQLoading(true);
    try {
      const res = await api.adminListQuestions(user.id);
      if (res.ok) {
        if (res.questions) setQuestionsList(res.questions);
        if (res.packs) setPacksList(res.packs);
      } else {
        notifyError(res.error || 'Ошибка загрузки вопросов');
      }
    } finally {
      setQLoading(false);
    }
  };

  const handleSaveQuestion = async (qId: number) => {
    if (!editingQText.trim()) return notifyError('Текст вопроса не может быть пустым');
    setQLoading(true);
    try {
      const res = await api.adminUpdateQuestion(user.id, qId, editingQText.trim());
      if (res.ok) {
        setEditingQId(null);
        notifySuccess('Вопрос обновлён');
        await loadQuestions();
        onRefreshData();
      } else {
        notifyError(res.error || 'Ошибка обновления');
      }
    } finally {
      setQLoading(false);
    }
  };

  const handleCreateQuestion = async () => {
    if (!newQText.trim()) return notifyError('Введите текст вопроса');
    setQLoading(true);
    try {
      const res = await api.adminCreateQuestion(user.id, newQPackId, newQText.trim());
      if (res.ok) {
        setNewQText('');
        setShowAddQ(false);
        notifySuccess(res.message || 'Вопрос добавлен');
        await loadQuestions();
      } else {
        notifyError(res.error || 'Ошибка добавления');
      }
    } finally {
      setQLoading(false);
    }
  };

  const handleDeleteQuestion = async (qId: number) => {
    setQLoading(true);
    try {
      const res = await api.adminDeleteQuestion(user.id, qId);
      if (res.ok) {
        setConfirmDeleteQId(null);
        notifySuccess('Вопрос удалён');
        await loadQuestions();
      } else {
        setConfirmDeleteQId(null);
        notifyError(res.error || 'Не удалось удалить');
      }
    } finally {
      setQLoading(false);
    }
  };

  const notifySuccess = (msg: string) => {
    tg.haptic.notification('success');
    setStatusMessage(msg);
    setErrorMessage(null);
    setTimeout(() => setStatusMessage(null), 4000);
    loadStats();
    onRefreshData();
  };

  const notifyError = (msg: string) => {
    tg.haptic.notification('error');
    setErrorMessage(msg);
    setTimeout(() => setErrorMessage(null), 4000);
  };

  const handleSendReminders = async () => {
    setLoading(true);
    try {
      const res = await api.adminSendDailyReminders(user.id);
      if (res.ok) notifySuccess(res.message || `Отправлено напоминаний: ${res.sentCount || 0}`);
      else notifyError(res.error || 'Ошибка рассылки');
    } finally {
      setLoading(false);
    }
  };

  const handleSetQuestion = async (customIndex?: number) => {
    if (!pair?.id) return notifyError('Сначала подключите пару');
    const idx = Math.max(1, Math.min(160, customIndex ?? targetQuestionIndex));
    setTargetQuestionIndex(idx);
    setLoading(true);
    try {
      const res = await api.adminSetQuestion(user.id, pair.id, idx);
      if (res.ok) notifySuccess(`Вопрос переключен на #${idx}`);
      else notifyError(res.error || 'Ошибка');
    } finally {
      setLoading(false);
    }
  };

  const handleResetMyAnswer = async () => {
    if (!pair?.id) return notifyError('Пара не подключена');
    setLoading(true);
    try {
      const res = await api.adminResetAnswers(user.id, pair.id, undefined, user.id);
      if (res.ok) notifySuccess('Ваш ответ сброшен.');
      else notifyError(res.error || 'Ошибка');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPartnerAnswer = async () => {
    if (!pair?.id || !partner?.id) return notifyError('Партнер не подключен');
    setLoading(true);
    try {
      const res = await api.adminResetAnswers(user.id, pair.id, undefined, partner.id);
      if (res.ok) notifySuccess('Ответ партнера сброшен.');
      else notifyError(res.error || 'Ошибка');
    } finally {
      setLoading(false);
    }
  };

  const handleForceReveal = async () => {
    if (!pair?.id) return notifyError('Пара не подключена');
    setLoading(true);
    try {
      const targetQId = activeQuestionId ?? pair.current_question_index;
      const res = await api.adminForceReveal(user.id, pair.id, targetQId);
      if (res.ok) notifySuccess('Ответы раскрыты!');
      else notifyError(res.error || 'Ошибка');
    } finally {
      setLoading(false);
    }
  };

  const handleUnlockPacks = async (targetPairId?: string) => {
    const pId = targetPairId || pair?.id;
    if (!pId) return notifyError('Пара не подключена');
    setLoading(true);
    try {
      const res = await api.adminUnlockAllPacks(user.id, pId);
      if (res.ok) notifySuccess('Все 5 паков разблокированы!');
      else notifyError(res.error || 'Ошибка');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPair = async (targetPairId?: string) => {
    const pId = targetPairId || pair?.id;
    if (!pId) return notifyError('Пара не подключена');
    if (!window.confirm('Точно удалить пару и сбросить ответы?')) return;
    setLoading(true);
    try {
      const res = await api.adminResetPair(user.id, pId);
      if (res.ok) {
        notifySuccess('Пара удалена.');
        if (!targetPairId) onClose();
      } else {
        notifyError(res.error || 'Ошибка');
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#08080A] flex flex-col animate-fadeIn">
      {/* Sticky Top Navigation Bar */}
      <header className="shrink-0 px-4 py-3.5 border-b border-white/10 bg-[#0D0D11]/95 backdrop-blur-xl flex items-center justify-between">
        <button
          onClick={onClose}
          className="flex items-center gap-1.5 text-xs font-semibold text-neutral-300 hover:text-white py-1.5 px-2.5 rounded-xl bg-white/[0.06] border border-white/10"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад</span>
        </button>

        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-300" />
          <span className="text-sm font-bold text-white">Админка (@{user.username || 'Trubik1'})</span>
        </div>

        <button
          onClick={loadStats}
          className="p-2 rounded-xl bg-white/[0.06] border border-white/10 text-neutral-300 hover:text-white"
          title="Обновить"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </header>

      {/* Scrollable Page Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-16 max-w-lg w-full mx-auto flex flex-col gap-4">
        {/* Status Alerts */}
        {statusMessage && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Stats Row */}
        {stats && (
          <div className="grid grid-cols-3 gap-2.5">
            <div className="liquid-glass p-3 text-center">
              <div className="text-[11px] text-neutral-400">Люди</div>
              <div className="text-lg font-bold text-white mt-0.5">{stats.totalUsers}</div>
            </div>
            <div className="liquid-glass p-3 text-center">
              <div className="text-[11px] text-neutral-400">Пары</div>
              <div className="text-lg font-bold text-white mt-0.5">{stats.totalPairs}</div>
            </div>
            <div className="liquid-glass p-3 text-center">
              <div className="text-[11px] text-neutral-400">Ответы</div>
              <div className="text-lg font-bold text-white mt-0.5">{stats.totalAnswers}</div>
            </div>
          </div>
        )}

        {/* Product Analytics Row */}
        {analytics && (
          <div className="grid grid-cols-3 gap-2.5">
            <div className="liquid-glass p-3 text-center">
              <div className="text-[11px] text-neutral-400">DAU (пары)</div>
              <div className="text-base font-bold text-emerald-300 mt-0.5">{analytics.activeTodayPairs}</div>
            </div>
            <div className="liquid-glass p-3 text-center">
              <div className="text-[11px] text-neutral-400">Ждут ответа</div>
              <div className="text-base font-bold text-amber-300 mt-0.5">{analytics.pendingPairsCount}</div>
            </div>
            <div className="liquid-glass p-3 text-center">
              <div className="text-[11px] text-neutral-400">Выручка ⭐</div>
              <div className="text-base font-bold text-white mt-0.5">{analytics.totalStarsEarned}</div>
            </div>
          </div>
        )}

        {/* Question Ratings Analytics */}
        {analytics?.questionRatings && analytics.questionRatings.totalRatings > 0 && (
          <div className="liquid-glass p-4 flex flex-col gap-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Оценки вопросов (1–10)</span>
              <span className="text-[11px] text-neutral-400">
                Всего оценок: {analytics.questionRatings.totalRatings}
              </span>
            </div>
            {analytics.questionRatings.topRatedQuestions?.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-medium text-emerald-300">Топ по оценкам</div>
                {analytics.questionRatings.topRatedQuestions.slice(0, 3).map((q: any) => (
                  <div key={`top-${q.questionId}`} className="flex items-center justify-between gap-2 bg-white/[0.03] rounded-lg px-2.5 py-1.5">
                    <span className="text-neutral-200 truncate">{q.questionText}</span>
                    <span className="shrink-0 font-mono text-emerald-300 font-semibold">
                      {q.avgRating} ({q.count})
                    </span>
                  </div>
                ))}
              </div>
            )}
            {analytics.questionRatings.lowestRatedQuestions?.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="text-[11px] font-medium text-rose-300">Худшие оценки</div>
                {analytics.questionRatings.lowestRatedQuestions.slice(0, 3).map((q: any) => (
                  <div key={`low-${q.questionId}`} className="flex items-center justify-between gap-2 bg-white/[0.03] rounded-lg px-2.5 py-1.5">
                    <span className="text-neutral-200 truncate">{q.questionText}</span>
                    <span className="shrink-0 font-mono text-rose-300 font-semibold">
                      {q.avgRating} ({q.count})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/10">
          <button
            onClick={() => setActiveTab('controls')}
            className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'controls'
                ? 'bg-white text-black'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Моя пара</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('directory');
              loadStats();
            }}
            className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'directory'
                ? 'bg-white text-black'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Юзеры</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('questions');
              loadQuestions();
            }}
            className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'questions'
                ? 'bg-white text-black'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Вопросы</span>
          </button>
        </div>

        {activeTab === 'controls' ? (
          <div className="flex flex-col gap-4">
            {/* Current Pair Card */}
            <div className="liquid-glass p-4 flex flex-col gap-2 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-400">Статус:</span>
                <span className="font-semibold text-white">
                  {pair ? (pair.user2_id ? 'Активна' : 'Ждёт партнёра') : 'Без пары'}
                </span>
              </div>
              {pair && (
                <>
                  <div className="flex justify-between">
                    <span className="text-neutral-400">Код пары:</span>
                    <span className="font-mono text-white select-all">{pair.invite_code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-400">Вопрос №:</span>
                    <span className="font-semibold text-white">{pair.current_question_index}</span>
                  </div>
                  {partner && (
                    <div className="flex justify-between">
                      <span className="text-neutral-400">Партнер:</span>
                      <span className="font-semibold text-white">
                        {partner.username ? `@${partner.username}` : partner.first_name}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Reaction Animation Test Card */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-neutral-300 px-1">
                Тест анимации реакций
              </span>
              <BlindRevealCard
                partner={partner || { id: 0, first_name: 'Партнёр' }}
                partnerAnswered={true}
                partnerAnswer="Тестовый ответ для проверки анимации реакций (нажми на ❤️ или 🔥)"
                isRevealed={true}
                myAnswer="Мой ответ"
                partnerReaction={testReaction}
                onReact={(emoji) => {
                  setTestReaction(emoji);
                }}
              />
            </div>

            {/* Logo G1 Ribbon Animation Preview */}
            <div className="liquid-glass p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-24 h-24 rounded-2xl bg-[#08080A] border border-white/12 flex items-center justify-center overflow-hidden shrink-0">
                  <GlassHeartRibbonAnimation size={92} loop={true} replayKey={logoReplayKey} />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-white">Анимация логотипа G1</span>
                  <span className="text-[11px] text-neutral-400 leading-snug">
                    Стеклянные ленты снизу складываются в сердце и уходят вниз.
                  </span>
                </div>
              </div>
              <button
                onClick={() => setLogoReplayKey((k) => k + 1)}
                className="shrink-0 px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/14 border border-white/14 text-xs font-semibold text-white"
              >
                Сначала
              </button>
            </div>

            {/* Question Switcher */}
            <div className="liquid-glass p-4 flex flex-col gap-2.5">
              <span className="text-xs font-semibold text-neutral-200">Переключить вопрос (1–160)</span>
              <div className="flex gap-2 items-center">
                <button
                  onClick={() => handleSetQuestion(targetQuestionIndex - 1)}
                  disabled={loading || !pair || targetQuestionIndex <= 1}
                  className="p-2.5 rounded-xl bg-white/[0.06] border border-white/14 text-white disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={160}
                  value={targetQuestionIndex}
                  onChange={(e) => setTargetQuestionIndex(Number(e.target.value))}
                  className="w-20 px-2 py-2 text-center rounded-xl bg-black/50 border border-white/14 text-xs font-semibold text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  onClick={() => handleSetQuestion(targetQuestionIndex + 1)}
                  disabled={loading || !pair || targetQuestionIndex >= 160}
                  className="p-2.5 rounded-xl bg-white/[0.06] border border-white/14 text-white disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleSetQuestion()}
                  disabled={loading || !pair}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-white text-black text-xs font-semibold disabled:opacity-40"
                >
                  Открыть
                </button>
              </div>
            </div>

            {/* Answer Controls */}
            <div className="liquid-glass p-4 flex flex-col gap-2.5">
              <span className="text-xs font-semibold text-neutral-200">Управление ответами</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleResetMyAnswer}
                  disabled={loading || !pair}
                  className="py-2.5 px-3 rounded-xl bg-white/[0.06] border border-white/12 text-xs font-medium text-neutral-200 flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Сбросить мой</span>
                </button>
                <button
                  onClick={handleResetPartnerAnswer}
                  disabled={loading || !pair || !partner}
                  className="py-2.5 px-3 rounded-xl bg-white/[0.06] border border-white/12 text-xs font-medium text-neutral-200 flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Сбросить партнёра</span>
                </button>
              </div>
              <button
                onClick={handleSendReminders}
                disabled={loading}
                className="w-full py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/14 border border-white/16 text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <BellRing className="w-3.5 h-3.5 text-amber-300" />
                <span>Напомнить не ответившим</span>
              </button>
            </div>

            {/* Packs & Animations */}
            <div className="liquid-glass p-4 flex flex-col gap-2.5">
              <span className="text-xs font-semibold text-neutral-200">Паки и тесты эффектов (0 Stars)</span>
              <button
                onClick={() => handleUnlockPacks()}
                disabled={loading || !pair}
                className="w-full py-2.5 px-3 rounded-xl bg-white/[0.06] border border-white/12 text-xs font-medium text-neutral-200 flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Unlock className="w-3.5 h-3.5 text-amber-300" />
                <span>Открыть все 5 паков бесплатно</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    tg.haptic.notification('success');
                    onClose();
                    setTimeout(() => fireHeartsExplosion(), 120);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-white/[0.06] border border-white/14 text-xs font-medium text-white text-center"
                >
                  💖 Салют сердец
                </button>
                <button
                  onClick={async () => {
                    setLoading(true);
                    try {
                      const res = await api.adminTestEffect(user.id);
                      if (res.ok) notifySuccess('Эффект ❤️ отправлен в чат бота!');
                      else notifyError(res.error || 'Ошибка');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  disabled={loading}
                  className="py-2.5 px-3 rounded-xl bg-white/[0.06] border border-white/14 text-xs font-medium text-white text-center disabled:opacity-40"
                >
                  💌 Эффект в боте
                </button>
              </div>
              {onTestStreakAnimation && (
                <button
                  onClick={() => {
                    onClose();
                    setTimeout(() => onTestStreakAnimation(), 120);
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/14 border border-white/16 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5"
                >
                  <span>🔥 Тест анимации стрика</span>
                </button>
              )}
            </div>

            {/* Danger Zone */}
            <button
              onClick={() => handleResetPair()}
              disabled={loading || !pair}
              className="w-full py-3 px-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <UserX className="w-4 h-4" />
              <span>Расформировать текущую пару</span>
            </button>
          </div>
        ) : activeTab === 'directory' ? (
          <div className="flex flex-col gap-4">
            {/* Pairs Directory */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-neutral-300">
                Пары ({pairsList.length})
              </span>
              {pairsList.length === 0 ? (
                <div className="liquid-glass p-4 text-xs text-neutral-500 italic">Нет пар</div>
              ) : (
                pairsList.map((p) => (
                  <div key={p.id} className="liquid-glass p-4 flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">
                        {p.user1_display || p.user1_id} {p.user2_display ? `↔ ${p.user2_display}` : '(ожидает)'}
                      </span>
                      <span className="font-mono text-[11px] text-neutral-400">{p.invite_code}</span>
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      Вопрос #{p.current_question_index} • {p.user2_id ? 'Активна' : 'Ожидание'}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleUnlockPacks(p.id)}
                        disabled={loading}
                        className="flex-1 py-2 px-3 rounded-xl bg-white/[0.06] border border-white/12 text-xs text-neutral-200 font-medium"
                      >
                        Выдать паки
                      </button>
                      <button
                        onClick={() => handleResetPair(p.id)}
                        disabled={loading}
                        className="py-2 px-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 font-medium"
                      >
                        Удалить
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Users Directory */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-neutral-300">
                Пользователи ({usersList.length})
              </span>
              {usersList.map((u) => (
                <div key={u.id} className="liquid-glass p-3.5 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {u.username ? `@${u.username}` : u.first_name}
                    </div>
                    <div className="text-[11px] text-neutral-400 truncate">
                      Имя: {u.first_name}
                    </div>
                  </div>
                  <span className="text-[11px] px-2.5 py-1 rounded-full bg-white/[0.06] text-neutral-300 shrink-0">
                    {u.pair_id ? 'В паре' : 'Свободен'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Tab 3: Questions Manager */
          <div className="flex flex-col gap-3.5">
            {/* Search & Add Button */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  value={qSearch}
                  onChange={(e) => setQSearch(e.target.value)}
                  placeholder="Поиск по тексту или #номеру..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.04] border border-white/12 text-xs text-white placeholder-neutral-500 outline-none focus:border-white/30"
                />
              </div>
              <button
                onClick={() => setShowAddQ((v) => !v)}
                className="px-3 py-2 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить</span>
              </button>
            </div>

            {/* Add Question Form */}
            {showAddQ && (
              <div className="liquid-glass p-4 flex flex-col gap-2.5 border border-white/15">
                <select
                  value={newQPackId}
                  onChange={(e) => setNewQPackId(e.target.value)}
                  className="bg-black/65 border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  {(packsList.length ? packsList : [{ id: 'daily_free', title: 'Вопрос дня' }]).map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#111115] text-white">
                      {p.title}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={newQText}
                  onChange={(e) => setNewQText(e.target.value)}
                  placeholder="Текст нового вопроса..."
                  className="w-full p-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-neutral-500 outline-none resize-none"
                />
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setShowAddQ(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.06] text-xs text-neutral-300"
                  >
                    Отмена
                  </button>
                  <button
                    onClick={handleCreateQuestion}
                    disabled={qLoading || !newQText.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-white text-black text-xs font-semibold disabled:opacity-40"
                  >
                    Сохранить
                  </button>
                </div>
              </div>
            )}

            {/* Pack Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                onClick={() => setQPackFilter('all')}
                className={`px-3 py-1.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
                  qPackFilter === 'all' ? 'bg-white text-black' : 'bg-white/[0.05] text-neutral-300 border border-white/10'
                }`}
              >
                Все ({questionsList.length})
              </button>
              {packsList.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setQPackFilter(p.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-medium shrink-0 transition-colors ${
                    qPackFilter === p.id ? 'bg-white text-black' : 'bg-white/[0.05] text-neutral-300 border border-white/10'
                  }`}
                >
                  {p.title}
                </button>
              ))}
            </div>

            {/* Questions List */}
            {qLoading && questionsList.length === 0 ? (
              <div className="flex justify-center py-8">
                <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {questionsList
                  .filter((q) => qPackFilter === 'all' || q.pack_id === qPackFilter)
                  .filter((q) => {
                    const s = qSearch.trim().toLowerCase();
                    if (!s) return true;
                    return (
                      q.question_text.toLowerCase().includes(s) ||
                      `#${q.order_num}`.includes(s) ||
                      String(q.order_num) === s
                    );
                  })
                  .map((q) => (
                    <div key={q.id} className="liquid-glass p-3.5 flex flex-col gap-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-white bg-white/[0.08] px-2 py-0.5 rounded-md shrink-0">
                            #{q.order_num}
                          </span>
                          <span className="text-[11px] text-neutral-400 truncate">
                            {q.pack_title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {q.avgRating !== null && (
                            <span className="text-[11px] font-mono text-amber-300">
                              ⭐ {q.avgRating} ({q.ratingCount})
                            </span>
                          )}
                          <button
                            onClick={() => {
                              setEditingQId(q.id);
                              setEditingQText(q.question_text);
                              setConfirmDeleteQId(null);
                            }}
                            className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/12 text-neutral-300 hover:text-white"
                            aria-label="Редактировать вопрос"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setConfirmDeleteQId(confirmDeleteQId === q.id ? null : q.id);
                              setEditingQId(null);
                            }}
                            className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300"
                            aria-label="Удалить вопрос"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {editingQId === q.id ? (
                        <div className="flex flex-col gap-2 pt-1">
                          <textarea
                            rows={2}
                            maxLength={300}
                            value={editingQText}
                            onChange={(e) => setEditingQText(e.target.value)}
                            className="w-full p-2.5 rounded-xl bg-black/55 border border-white/20 text-xs text-white outline-none resize-none"
                          />
                          <div className="flex gap-2 justify-end">
                            <button
                              onClick={() => setEditingQId(null)}
                              className="px-3 py-1 rounded-lg bg-white/[0.06] text-neutral-300"
                            >
                              Отмена
                            </button>
                            <button
                              onClick={() => handleSaveQuestion(q.id)}
                              disabled={qLoading}
                              className="px-3 py-1 rounded-lg bg-white text-black font-semibold"
                            >
                              Сохранить
                            </button>
                          </div>
                        </div>
                      ) : confirmDeleteQId === q.id ? (
                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25">
                          <span className="text-[11px] text-rose-200">
                            {q.answerCount > 0
                              ? `Уже есть ответы (${q.answerCount}) — удаление заблокировано`
                              : 'Удалить этот вопрос?'}
                          </span>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              onClick={() => setConfirmDeleteQId(null)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.08] text-neutral-200"
                            >
                              Отмена
                            </button>
                            {q.answerCount === 0 && (
                              <button
                                onClick={() => handleDeleteQuestion(q.id)}
                                disabled={qLoading}
                                className="px-2.5 py-1 rounded-lg bg-rose-500 text-white font-semibold"
                              >
                                Удалить
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-neutral-200 leading-relaxed">{q.question_text}</p>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
