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
  pairIndex: number;
  onAnswerSubmitted: (answer: string) => Promise<void>;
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
  pairIndex,
  onAnswerSubmitted,
  onTriggerMarathon,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [marathonLoading, setMarathonLoading] = useState(false);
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
      {/* 1. Next Question Chained Lock Card AT THE VERY TOP when both answered */}
      {isRevealed && (
        <div className="liquid-glass p-6 relative overflow-hidden flex flex-col items-center text-center gap-3.5 border border-white/15">
          {/* Stylized crossed metallic chains overlay */}
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'repeating-linear-gradient(28deg, transparent, transparent 14px, rgba(255,255,255,0.22) 14px, rgba(255,255,255,0.22) 17px), repeating-linear-gradient(-28deg, transparent, transparent 14px, rgba(255,255,255,0.22) 14px, rgba(255,255,255,0.22) 17px)',
            }}
          />

          <div className="relative z-10 w-12 h-12 rounded-2xl bg-black/70 border border-white/25 flex items-center justify-center shadow-lg">
            <Lock className="w-5 h-5 text-white" strokeWidth={1.75} />
          </div>

          <div className="relative z-10 flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-widest text-neutral-400 font-semibold">
              Следующий вопрос под замком
            </span>
            <div className="text-3xl font-bold tracking-wider text-white font-mono tabular-nums">
              {countdown}
            </div>
          </div>

          <button
            onClick={handleMarathonClick}
            disabled={marathonLoading}
            className="relative z-10 apple-btn-primary w-full h-11 text-xs font-semibold gap-1.5 shadow-xl"
          >
            {marathonLoading ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Открыть досрочно · 5</span>
                <TelegramStarIcon className="w-4 h-4" />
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
          onNudgePartner={() => api.nudgePartner(user.id)}
        />
      </div>
    </div>
  );
};
