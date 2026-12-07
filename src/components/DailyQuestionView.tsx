import React, { useState, useEffect } from 'react';
import { Lock } from 'lucide-react';
import { Question, User } from '../types.js';
import { DailyQuestionCard } from './DailyQuestionCard.js';
import { BlindRevealCard } from './BlindRevealCard.js';
import { AnswerInput } from './AnswerInput.js';
import { TelegramStarIcon } from './TelegramStarIcon.js';
import { tg } from '../utils/telegram.js';
import { api } from '../api.js';
import { fireRevealConfetti, fireSuperMatchHearts } from '../utils/confetti.js';

interface DailyQuestionViewProps {
  user: User;
  partner: User | null;
  question: Question;
  myAnswer: string | null;
  partnerAnswered: boolean;
  partnerAnswer: string | null;
  isRevealed: boolean;
  partnerReaction?: string | null;
  myReaction?: string | null;
  streak?: number;
  recoverableStreak?: number;
  missedDaysCount?: number;
  recoveriesLeft?: number;
  pairIndex: number;
  onAnswerSubmitted: (answer: string) => Promise<void>;
  onReact?: (reaction: string) => Promise<void>;
  onRecoverStreak?: () => Promise<void>;
  onTriggerMarathon: () => void;
  onOpenStore: () => void;
}

function getCountdownToMidnight(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const DailyQuestionView: React.FC<DailyQuestionViewProps> = ({
  user,
  partner,
  question,
  myAnswer,
  partnerAnswered,
  partnerAnswer,
  isRevealed,
  partnerReaction,
  myReaction,
  streak = 0,
  recoverableStreak = 0,
  missedDaysCount = 0,
  recoveriesLeft = 3,
  pairIndex,
  onAnswerSubmitted,
  onReact,
  onRecoverStreak,
  onTriggerMarathon,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [marathonLoading, setMarathonLoading] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [countdown, setCountdown] = useState(getCountdownToMidnight);

  useEffect(() => {
    if (!isRevealed) return;
    const timer = setInterval(() => {
      setCountdown(getCountdownToMidnight());
    }, 1000);
    return () => clearInterval(timer);
  }, [isRevealed]);

  const handleSubmit = async (text: string) => {
    setIsSubmitting(true);
    try {
      await onAnswerSubmitted(text);
      if (partnerAnswered) {
        tg.haptic.notification('success');
        if (partnerAnswer && text.trim().toLowerCase() === partnerAnswer.trim().toLowerCase()) {
          fireSuperMatchHearts();
        } else {
          fireRevealConfetti();
        }
      } else {
        tg.haptic.impact('medium');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarathonClick = async () => {
    tg.haptic.impact('medium');
    setMarathonLoading(true);
    const isLocalDev =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    try {
      const invoiceRes = await api.createInvoice(user.id, 'marathon', 'marathon');
      if (invoiceRes.ok && invoiceRes.invoiceLink) {
        const status = await tg.openInvoice(invoiceRes.invoiceLink);
        if (status === 'paid') {
          if (isLocalDev) await api.mockPurchase(user.id, 'marathon', 'marathon');
          tg.haptic.notification('success');
          fireRevealConfetti();
          setTimeout(() => onTriggerMarathon(), 600);
        }
      } else if (isLocalDev) {
        await api.mockPurchase(user.id, 'marathon', 'marathon');
        tg.haptic.notification('success');
        fireRevealConfetti();
        onTriggerMarathon();
      } else {
        tg.haptic.notification('error');
      }
    } finally {
      setMarathonLoading(false);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto px-4 pb-32 pt-2 flex flex-col gap-4 animate-fadeIn">
      {/* 0. Streak Recovery Banner (when streak broke but monthly freezes remain) */}
      {streak === 0 && recoverableStreak >= 1 && missedDaysCount >= 1 && recoveriesLeft >= missedDaysCount && onRecoverStreak && (
        <div className="liquid-glass p-4 border border-sky-400/25 bg-sky-500/[0.06] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span>🧊</span>
              <span>Спасти серию ({recoverableStreak} дн.)</span>
            </div>
            <div className="text-[11px] text-neutral-300 mt-0.5 leading-snug">
              Спишется {missedDaysCount} из {recoveriesLeft} восстановлений в этом месяце
            </div>
          </div>
          <button
            disabled={recovering}
            onClick={async () => {
              setRecovering(true);
              tg.haptic.impact('medium');
              try {
                await onRecoverStreak();
                tg.haptic.notification('success');
              } finally {
                setRecovering(false);
              }
            }}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-black text-xs font-bold transition-colors disabled:opacity-50"
          >
            {recovering ? '...' : 'Восстановить'}
          </button>
        </div>
      )}

      {/* 1. Next Question Lock Card AT THE VERY TOP when both answered */}
      {isRevealed && (
        <div className="liquid-glass p-5 flex items-center justify-between gap-4 border border-white/12">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/12 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4 text-neutral-200" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-neutral-400 font-medium">
                Следующий вопрос через
              </div>
              <div className="text-xl font-bold tracking-wider text-white font-mono tabular-nums mt-0.5">
                {countdown}
              </div>
            </div>
          </div>

          <button
            onClick={handleMarathonClick}
            disabled={marathonLoading}
            className="shrink-0 apple-btn-primary px-4 h-10 text-xs font-semibold gap-1.5"
          >
            {marathonLoading ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Открыть · 5</span>
                <TelegramStarIcon className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      )}

      {/* 2. Today's Question Card */}
      <DailyQuestionCard question={question} pairIndex={pairIndex} />

      {/* 3. My Answer Input Form */}
      <div className="flex flex-col gap-1.5">
        <AnswerInput
          myAnswer={myAnswer}
          isRevealed={isRevealed}
          myReaction={myReaction}
          partnerName={partner?.first_name}
          onSubmit={handleSubmit}
          isLoading={isSubmitting}
        />
      </div>

      {/* 4. Partner's Answer (Blind Reveal or Revealed) */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-medium text-neutral-400">
            Ответ партнера
          </span>
        </div>
        <BlindRevealCard
          partner={partner}
          partnerAnswered={partnerAnswered}
          partnerAnswer={partnerAnswer}
          isRevealed={isRevealed}
          myAnswer={myAnswer}
          partnerReaction={partnerReaction}
          onReact={onReact}
          onNudgePartner={() => api.nudgePartner(user.id)}
        />
      </div>
    </div>
  );
};
