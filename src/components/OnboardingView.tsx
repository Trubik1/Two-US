import React, { useState, useEffect } from 'react';
import { Heart, Share2, Copy, Check, ArrowRight, Calendar, ShieldCheck, Sparkles, AlertCircle, RefreshCw } from 'lucide-react';
import { User, Pair } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { fireRevealConfetti } from '../utils/confetti.js';
import { Avatar } from './Avatar.js';
import { formatRelationshipDuration } from '../utils/date.js';

interface OnboardingViewProps {
  user: User;
  pair: Pair | null;
  initialStartParam?: string | null;
  onPairJoined: () => void;
}

function extractIncomingStartParam(fallback?: string | null): string | null {
  if (fallback && fallback.startsWith('pair_')) return fallback;
  try {
    const tgApp = window.Telegram?.WebApp;
    if (tgApp?.initDataUnsafe?.start_param) {
      return tgApp.initDataUnsafe.start_param;
    }
    if (tgApp?.initData) {
      const initParams = new URLSearchParams(tgApp.initData);
      const sp = initParams.get('start_param');
      if (sp) return sp;
    }
    const searchParams = new URLSearchParams(window.location.search);
    const fromSearch =
      searchParams.get('tgWebAppStartParam') ||
      searchParams.get('startapp') ||
      searchParams.get('start') ||
      searchParams.get('code');
    if (fromSearch) return fromSearch;

    if (window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const fromHash =
        hashParams.get('tgWebAppStartParam') ||
        hashParams.get('startapp') ||
        hashParams.get('start') ||
        hashParams.get('code');
      if (fromHash) return fromHash;

      const nestedData = hashParams.get('tgWebAppData');
      if (nestedData) {
        const nestedParams = new URLSearchParams(nestedData);
        const sp = nestedParams.get('start_param');
        if (sp) return sp;
      }
    }
  } catch {}
  return null;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({ user, pair, initialStartParam, onPairJoined }) => {
  const [activeMode, setActiveMode] = useState<'create' | 'join'>('create');
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Relationship Start Date state (default: today)
  const todayIso = new Date().toISOString().split('T')[0];
  const [startDate, setStartDate] = useState<string>(() => {
    return pair?.relationship_start_date || todayIso;
  });

  // Mutual Consent Modal state (when user is about to accept a partner's invite)
  const [invitePreview, setInvitePreview] = useState<{
    code: string;
    inviterName: string;
    inviterPhoto?: string;
    suggestedDate?: string;
  } | null>(null);

  const inviteCode = pair?.invite_code || '';
  const botUsername = 'two_us_bot';
  const inviteUrl = `https://t.me/${botUsername}?start=pair_${inviteCode}`;

  // Check URL parameters, hash, Telegram initData, and backend startParam for pair_CODE
  useEffect(() => {
    const startParam = extractIncomingStartParam(initialStartParam);
    if (startParam && startParam.toUpperCase().startsWith('PAIR_')) {
      const incomingCode = startParam.replace(/^pair_/i, '').trim().toUpperCase();
      if (incomingCode) {
        setCode(incomingCode);
        setActiveMode('join');
        fetchInvitePreview(incomingCode);
      }
    }
  }, [initialStartParam]);

  // Live polling for partner confirmation when creator is waiting
  useEffect(() => {
    if (!pair?.id || pair.user2_id || activeMode !== 'create') return;

    let isSubscribed = true;
    const interval = setInterval(async () => {
      try {
        const res = await api.checkPairStatus(pair.id, user.id);
        if (!isSubscribed) return;
        if (res.ok && (res.isPaired || res.status === 'accepted')) {
          clearInterval(interval);
          tg.haptic.notification('success');
          fireRevealConfetti();
          onPairJoined();
        }
      } catch {}
    }, 3000);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [pair?.id, pair?.user2_id, activeMode, onPairJoined]);

  const handleManualCheckStatus = async () => {
    if (!pair?.id || loading) return;
    setLoading(true);
    tg.haptic.impact('medium');
    try {
      const res = await api.checkPairStatus(pair.id, user.id);
      if (res.ok && (res.isPaired || res.status === 'accepted')) {
        tg.haptic.notification('success');
        fireRevealConfetti();
        onPairJoined();
      } else {
        tg.haptic.notification('warning');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchInvitePreview = async (targetCode: string) => {
    const normalized = targetCode.trim().toUpperCase().replace(/^PAIR_/, '');
    if (inviteCode && normalized === inviteCode.toUpperCase()) {
      setError('Это ваш собственный код приглашения — отправьте его партнёру');
      setInvitePreview(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await api.getPairInfo(normalized, user.id);
      if (res.ok && res.inviter) {
        setInvitePreview({
          code: normalized,
          inviterName: res.inviter.first_name,
          inviterPhoto: res.inviter.photo_url,
          suggestedDate: res.relationshipStartDate || startDate,
        });
        if (res.relationshipStartDate) {
          setStartDate(res.relationshipStartDate);
        }
      } else {
        setInvitePreview(null);
        setError(res.error || 'Код приглашения не найден');
      }
    } catch (err: any) {
      setInvitePreview(null);
      setError(err?.message || 'Не удалось проверить пригласительный код');
    } finally {
      setLoading(false);
    }
  };

  const handleShare = () => {
    tg.haptic.impact('medium');
    tg.shareInvite(
      inviteUrl,
      `Привет! Присоединяйся ко мне в Two Us 💕 Будем каждый вечер отвечать на один вопрос со слепыми ответами. Код нашей пары: ${inviteCode}`
    );
  };

  const handleCopy = () => {
    tg.haptic.impact('light');
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handleDateChange = async (newDate: string) => {
    setStartDate(newDate);
    if (pair?.id) {
      await api.updateRelationshipDate(pair.id, newDate, user.id);
    }
  };

  const handleInspectCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || loading) return;
    tg.haptic.impact('medium');
    fetchInvitePreview(code.trim().toUpperCase());
  };

  // Explicit Mutual Consent Submission
  const handleConfirmMutualConsent = async () => {
    if (!invitePreview || loading) return;
    setLoading(true);
    setError(null);
    tg.haptic.impact('heavy');

    try {
      const res = await api.joinPair(user.id, invitePreview.code, startDate);
      if (res.ok) {
        tg.haptic.notification('success');
        fireRevealConfetti();
        setInvitePreview(null);
        onPairJoined();
      } else {
        tg.haptic.notification('error');
        setError(res.error || 'Не удалось подтвердить создание пары');
      }
    } catch (err: any) {
      setError(err.message || 'Ошибка подключения');
    } finally {
      setLoading(false);
    }
  };

  const durationPreview = formatRelationshipDuration(startDate, 1);

  return (
    <div className="w-full max-w-lg mx-auto px-4 py-8 flex flex-col items-center justify-center min-h-[85vh] animate-fadeIn relative">
      {/* Mutual Consent Modal Overlay */}
      {invitePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-2xl animate-fadeIn">
          <div className="liquid-glass w-full max-w-md p-6 sm:p-7 shadow-2xl relative border-white/20 flex flex-col items-center text-center">
            {/* Romantic Avatars Connection */}
            <div className="relative flex items-center justify-center my-3">
              <Avatar
                name={invitePreview.inviterName}
                photoUrl={invitePreview.inviterPhoto}
                size="lg"
              />
              <div className="w-10 h-10 rounded-full bg-white/[0.08] border border-white/20 flex items-center justify-center mx-3 z-10 text-white shadow-lg animate-pulse">
                <Heart className="w-4 h-4 fill-white text-white" />
              </div>
              <Avatar
                name={user.first_name}
                photoUrl={user.photo_url}
                size="lg"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/12 text-[11px] font-semibold text-neutral-300 mt-2">
              <Sparkles className="w-3.5 h-3.5 text-white" />
              <span>Приглашение в пару</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-3">
              {invitePreview.inviterName} приглашает вас в Two Us
            </h2>
            <p className="text-xs text-neutral-400 mt-2 max-w-xs leading-relaxed">
              Вы создаете приватное пространство для двоих. Каждый день один искренний вопрос, ответ на который откроется только тогда, когда ответят оба.
            </p>

            {/* Anniversary / Relationship Date Confirmation */}
            <div className="w-full p-4 rounded-2xl bg-white/[0.04] border border-white/12 mt-5 text-left flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span className="flex items-center gap-1.5 text-neutral-300">
                  <Calendar className="w-4 h-4 text-white" />
                  Дата начала отношений
                </span>
                <span className="text-[11px] text-neutral-400 font-medium">
                  {durationPreview}
                </span>
              </div>
              <input
                type="date"
                value={startDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/14 text-sm font-medium text-white focus:outline-none focus:border-white/40"
              />
              <span className="text-[10px] text-neutral-400">
                Вы можете подтвердить или скорректировать дату вашего союза.
              </span>
            </div>

            {/* Consent Agreement Box */}
            <div className="w-full p-3.5 rounded-xl bg-white/[0.03] border border-white/10 mt-3 flex items-start gap-2.5 text-left">
              <ShieldCheck className="w-4 h-4 text-white flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-neutral-300 leading-snug">
                Оба партнера подтверждают взаимное согласие, честность ответов и уважение личных границ друг друга.
              </p>
            </div>

            {error && (
              <div className="flex items-center gap-1.5 text-xs text-red-400 font-medium mt-3">
                <AlertCircle className="w-4 h-4" />
                <span>{error}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="w-full flex flex-col gap-2.5 mt-6">
              <button
                onClick={handleConfirmMutualConsent}
                disabled={loading}
                className="apple-btn-primary w-full text-sm font-semibold py-3 gap-2 shadow-xl"
              >
                <span>✨ Подтверждаю, мы пара! Создать пространство</span>
              </button>

              <button
                onClick={() => setInvitePreview(null)}
                className="w-full py-2.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
              >
                Отклонить или ввести другой код
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Glass Panel */}
      <div className="liquid-glass w-full p-6 sm:p-8 flex flex-col items-center text-center relative overflow-hidden">
        {/* Avatars Connection Preview */}
        <div className="relative flex items-center justify-center my-3">
          <Avatar
            name={user.first_name}
            photoUrl={user.photo_url}
            size="xl"
          />

          <div className="w-9 h-9 rounded-full bg-white/[0.08] border border-white/16 flex items-center justify-center mx-3 z-10 text-white shadow-sm">
            <Heart className="w-4 h-4 text-white" strokeWidth={1.5} />
          </div>

          <div className="w-16 h-16 rounded-full border border-dashed border-white/25 flex items-center justify-center bg-white/[0.03] text-neutral-400 text-xs font-semibold">
            Партнер
          </div>
        </div>

        {/* Titles */}
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-2">
          Two Us
        </h1>
        <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-xs leading-relaxed">
          Пространство для двоих со слепыми ответами. Ответ партнера открывается только тогда, когда ответите вы.
        </p>

        {/* Tab Segment Switcher: Create vs Join */}
        <div className="w-full grid grid-cols-2 p-1 rounded-2xl bg-white/[0.05] border border-white/10 mt-6 max-w-xs">
          <button
            onClick={() => {
              tg.haptic.selection();
              setActiveMode('create');
            }}
            className={`py-2 text-xs font-semibold rounded-xl transition-all ${
              activeMode === 'create'
                ? 'bg-white text-black shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Пригласить партнера
          </button>
          <button
            onClick={() => {
              tg.haptic.selection();
              setActiveMode('join');
            }}
            className={`py-2 text-xs font-semibold rounded-xl transition-all ${
              activeMode === 'join'
                ? 'bg-white text-black shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Ввести код пары
          </button>
        </div>

        {activeMode === 'create' ? (
          /* Mode 1: Partner A (Creator) */
          <div className="w-full mt-6 flex flex-col gap-4 text-left">
            {/* Relationship Start Date Picker */}
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12 shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span className="flex items-center gap-1.5 text-neutral-200">
                  <Calendar className="w-4 h-4 text-white" />
                  С какого момента вы вместе?
                </span>
                <span className="text-[11px] text-neutral-400 font-medium">
                  {durationPreview}
                </span>
              </div>
              <input
                type="date"
                value={startDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/14 text-sm font-medium text-white focus:outline-none focus:border-white/40"
              />
              <span className="text-[10px] text-neutral-400">
                Укажите дату начала отношений — в приложении будет вестись точный счёт ваших дней и памятных дат.
              </span>
            </div>

            {/* Invite Code Box */}
            {inviteCode && (
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12 flex flex-col items-center text-center gap-1 shadow-sm">
                <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                  Ваш персональный код пары
                </span>
                <span className="text-2xl font-bold tracking-widest text-white font-mono select-all">
                  {inviteCode}
                </span>
              </div>
            )}

            {/* Action Buttons */}
            <button
              onClick={handleShare}
              className="apple-btn-primary w-full text-sm font-semibold gap-2 shadow-lg py-3"
            >
              <Share2 className="w-4 h-4" strokeWidth={1.75} />
              <span>Отправить партнеру в Telegram</span>
            </button>

            <button
              onClick={handleCopy}
              className="apple-btn-glass w-full text-xs font-semibold gap-2 hover:bg-white/10 py-2.5"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-white" strokeWidth={1.5} />
                  <span>Ссылка скопирована</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" strokeWidth={1.5} />
                  <span>Скопировать ссылку</span>
                </>
              )}
            </button>

            {/* Pulsing Waiting Indicator & Quick Status Check */}
            <div className="mt-2 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <div className="relative flex items-center justify-center w-3 h-3 flex-shrink-0">
                  <span className="absolute w-full h-full rounded-full bg-white/40 animate-ping" />
                  <span className="relative w-2 h-2 rounded-full bg-white" />
                </div>
                <p className="text-[11px] text-neutral-300 leading-tight">
                  Ожидание подтверждения от партнера. Экран обновится сам, как только партнер нажмет «Подтверждаю, мы пара!».
                </p>
              </div>

              <button
                onClick={handleManualCheckStatus}
                disabled={loading}
                className="w-full py-1.5 px-3 rounded-xl bg-white/[0.05] border border-white/10 text-[11px] font-medium text-neutral-300 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'Проверка подключения...' : 'Проверить сейчас'}</span>
              </button>
            </div>
          </div>
        ) : (
          /* Mode 2: Partner B (Joiner) */
          <div className="w-full mt-6 flex flex-col gap-4 text-left">
            <form onSubmit={handleInspectCode} className="w-full flex flex-col gap-2">
              <label className="text-xs font-medium text-neutral-300">
                Введите код подключения от партнера
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="КОД ПАРЫ"
                  maxLength={10}
                  className="flex-1 px-4 py-3 rounded-xl bg-white/[0.04] border border-white/14 text-sm font-semibold tracking-wider text-white uppercase placeholder-neutral-500 focus:outline-none focus:border-white/40"
                />
                <button
                  type="submit"
                  disabled={!code.trim() || loading}
                  className="apple-btn-primary px-5 h-12 text-xs font-semibold text-black disabled:opacity-40"
                >
                  {loading ? '...' : (
                    <>
                      <span>Проверить</span>
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </>
                  )}
                </button>
              </div>
              {error && <span className="text-xs text-red-400 font-medium mt-1">{error}</span>}
            </form>

            <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/8 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-neutral-400 flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                После ввода кода вы увидите имя партнера и подтвердите дату отношений для взаимного согласия.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
