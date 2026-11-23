import React, { useState } from 'react';
import { Heart, Share2, Copy, Check, ArrowRight } from 'lucide-react';
import { User, Pair } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { fireRevealConfetti } from '../utils/confetti.js';
import { Avatar } from './Avatar.js';

interface OnboardingViewProps {
  user: User;
  pair: Pair | null;
  onPairJoined: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({ user, pair, onPairJoined }) => {
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inviteCode = pair?.invite_code || '';
  const botUsername = 'CoupleDailyQABot';
  const inviteUrl = `https://t.me/${botUsername}?start=pair_${inviteCode}`;

  const handleShare = () => {
    tg.haptic.impact('medium');
    tg.shareInvite(
      inviteUrl,
      'Привет! Присоединяйся ко мне в приложении «Двое: Вопрос Дня». Будем отвечать на один вопрос каждый вечер со слепыми ответами.'
    );
  };

  const handleCopy = () => {
    tg.haptic.impact('light');
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || loading) return;

    setLoading(true);
    setError(null);
    tg.haptic.impact('medium');

    try {
      const res = await api.joinPair(user.id, code.trim());
      if (res.ok) {
        tg.haptic.notification('success');
        fireRevealConfetti();
        onPairJoined();
      } else {
        tg.haptic.notification('error');
        setError(res.error || 'Код не найден');
      }
    } catch (err: any) {
      setError(err.message || 'Ошибка подключения');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto px-4 py-8 flex flex-col items-center justify-center min-h-[85vh] animate-fadeIn">
      <div className="liquid-glass w-full p-8 flex flex-col items-center text-center relative overflow-hidden">
        {/* Avatars Connection */}
        <div className="relative flex items-center justify-center my-4">
          <Avatar
            name={user.first_name}
            photoUrl={user.photo_url}
            size="xl"
          />

          <div className="w-9 h-9 rounded-full bg-white/[0.08] border border-white/16 flex items-center justify-center mx-2.5 z-10 text-neutral-200 shadow-sm">
            <Heart className="w-4 h-4 text-neutral-200" strokeWidth={1.5} />
          </div>

          <div className="w-16 h-16 rounded-full border border-dashed border-white/20 flex items-center justify-center bg-white/[0.03] text-neutral-400 text-sm font-semibold">
            +1
          </div>
        </div>

        {/* Titles */}
        <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight mt-2">
          Двое: Вопрос Дня
        </h1>
        <p className="text-xs sm:text-sm text-neutral-400 mt-2 max-w-xs leading-relaxed">
          Один искренний вопрос каждый вечер. Ответ партнера скрыт до тех пор, пока вы не ответите сами.
        </p>

        {/* Invite link and actions */}
        <div className="w-full mt-7 flex flex-col gap-3">
          {inviteCode && (
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12 flex flex-col items-center gap-1 shadow-sm">
              <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                Код подключения
              </span>
              <span className="text-2xl font-bold tracking-widest text-white font-mono select-all">
                {inviteCode}
              </span>
            </div>
          )}

          <button
            onClick={handleShare}
            className="apple-btn-primary w-full text-sm font-semibold gap-2 shadow-lg"
          >
            <Share2 className="w-4 h-4" strokeWidth={1.75} />
            <span>Отправить партнеру в Telegram</span>
          </button>

          <button
            onClick={handleCopy}
            className="apple-btn-glass w-full text-xs font-semibold gap-2 hover:bg-white/10"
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
        </div>

        {/* Or enter code */}
        <div className="w-full flex items-center my-6">
          <div className="flex-1 border-t border-white/10"></div>
          <span className="px-3 text-xs text-neutral-500 uppercase font-medium">или</span>
          <div className="flex-1 border-t border-white/10"></div>
        </div>

        <form onSubmit={handleJoin} className="w-full flex flex-col gap-2">
          <label className="text-xs font-medium text-neutral-400 text-left">
            У вас есть код от партнера?
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="КОД ПАРЫ"
              maxLength={10}
              className="flex-1 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/12 text-sm font-semibold tracking-wider text-white uppercase placeholder-neutral-500 focus:outline-none focus:border-white/30"
            />
            <button
              type="submit"
              disabled={!code.trim() || loading}
              className="apple-btn-glass px-5 h-11 text-xs font-semibold text-white disabled:opacity-40"
            >
              {loading ? (
                '...'
              ) : (
                <>
                  <span>Войти</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </>
              )}
            </button>
          </div>
          {error && <span className="text-xs text-red-400 font-medium mt-1">{error}</span>}
        </form>

        <div className="mt-6 flex items-center gap-1.5 text-xs text-neutral-500">
          <span>Ожидание подключения партнера</span>
        </div>
      </div>
    </div>
  );
};
