import React, { useState } from 'react';
import { X, Heart, Copy, Share2, Check } from 'lucide-react';
import { User, Pair } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { fireRevealConfetti } from '../utils/confetti.js';
import { Avatar } from './Avatar.js';

interface PairInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  pair: Pair | null;
  partner: User | null;
  onPairUpdated: () => void;
}

export const PairInviteModal: React.FC<PairInviteModalProps> = ({
  isOpen,
  onClose,
  user,
  pair,
  partner,
  onPairUpdated,
}) => {
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const inviteCode = pair?.invite_code || '';
  const botUsername = 'two_us_bot';
  const inviteUrl = `https://t.me/${botUsername}?startapp=pair_${inviteCode}`;

  const handleCopy = () => {
    tg.haptic.impact('light');
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handleShare = () => {
    tg.haptic.impact('medium');
    tg.shareInvite(
      inviteUrl,
      `Привет! Присоединяйся ко мне в Two Us 💕 Будем каждый вечер отвечать на один вопрос со слепыми ответами. Код нашей пары: ${inviteCode}`
    );
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    tg.haptic.impact('medium');

    try {
      const res = await api.joinPair(user.id, joinCode.trim());
      if (res.ok) {
        tg.haptic.notification('success');
        fireRevealConfetti();
        onPairUpdated();
        onClose();
      } else {
        tg.haptic.notification('error');
        setErrorMessage(res.error || 'Не удалось подключиться по этому коду');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Ошибка подключения');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xl animate-fadeIn">
      <div className="liquid-glass w-full max-w-md p-6 sm:p-7 shadow-2xl relative border-white/16">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <div className="text-center flex flex-col items-center mb-6">
          <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/[0.14] text-neutral-200 flex items-center justify-center mb-2.5 shadow-sm">
            <Heart className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />
          </div>

          <h3 className="text-xl font-semibold text-white tracking-tight">
            {partner ? 'Ваше пространство' : 'Подключение пары'}
          </h3>
          <p className="text-xs text-neutral-400 mt-1 max-w-xs leading-relaxed">
            Один вопрос каждый вечер. Ответы скрыты до тех пор, пока не ответят оба.
          </p>
        </div>

        {partner ? (
          <div className="flex flex-col items-center gap-3 py-3">
            <div className="flex items-center -space-x-2">
              <Avatar
                name={user.first_name}
                photoUrl={user.photo_url}
                size="lg"
              />
              <Avatar
                name={partner.first_name}
                photoUrl={partner.photo_url}
                size="lg"
              />
            </div>
            <div className="text-center">
              <div className="font-semibold text-sm text-white">
                Вы в паре с {partner.first_name}
              </div>
              <div className="text-xs text-neutral-300 font-medium mt-0.5">
                Синхронизировано
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {inviteCode && (
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12 flex flex-col items-center gap-1 shadow-sm">
                <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                  Код приглашения
                </span>
                <span className="text-2xl font-bold tracking-widest text-white font-mono select-all">
                  {inviteCode}
                </span>
                <span className="text-[11px] text-neutral-500">
                  Партнер может ввести этот код или перейти по ссылке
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

            <div className="relative my-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/10"></div>
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-2 bg-[#0E0E11] text-neutral-500">или</span>
              </div>
            </div>

            <form onSubmit={handleJoin} className="flex flex-col gap-2">
              <label className="text-xs font-medium text-neutral-400">
                Ввести код от партнера:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="КОД ПАРЫ"
                  maxLength={10}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/12 text-sm font-semibold text-center tracking-wider text-white uppercase placeholder-neutral-500 focus:outline-none focus:border-white/30"
                />
                <button
                  type="submit"
                  disabled={!joinCode.trim() || isSubmitting}
                  className="apple-btn-glass px-5 h-11 text-xs font-semibold text-white disabled:opacity-40"
                >
                  {isSubmitting ? '...' : 'Войти'}
                </button>
              </div>
              {errorMessage && (
                <span className="text-xs text-red-400 font-medium text-center mt-1">
                  {errorMessage}
                </span>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
