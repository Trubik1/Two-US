import React, { useState } from 'react';
import { Zap, Star } from 'lucide-react';
import { Question, User } from '../types.js';
import { DailyQuestionCard } from './DailyQuestionCard.js';
import { BlindRevealCard } from './BlindRevealCard.js';
import { AnswerInput } from './AnswerInput.js';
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
          await api.mockPurchase(user.id, 'marathon', 'marathon');
          tg.haptic.notification('success');
          fireRevealConfetti();
          onTriggerMarathon();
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
      {/* 1. Today's Question Card */}
      <DailyQuestionCard question={question} pairIndex={pairIndex} />

      {/* 2. My Answer Input Form (Primary action right below the question) */}
      <div className="flex flex-col gap-1.5">
        <AnswerInput
          myAnswer={myAnswer}
          isRevealed={isRevealed}
          onSubmit={handleSubmit}
          isLoading={isSubmitting}
        />
      </div>

      {/* 3. Partner's Answer (Blind Reveal or Revealed) */}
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

      {/* 4. Upsell: Marathon Mode button */}
      <div className="mt-2 p-4 liquid-glass flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-neutral-300 shrink-0">
            <Zap className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div>
            <div className="font-semibold text-xs text-white">
              Хотите ещё один вопрос?
            </div>
            <div className="text-[11px] text-neutral-400">
              Открыть следующий без ожидания вечера
            </div>
          </div>
        </div>

        <button
          onClick={handleMarathonClick}
          disabled={marathonLoading}
          className="apple-btn-glass px-3.5 h-9 text-xs font-semibold gap-1.5 shrink-0"
        >
          {marathonLoading ? (
            '...'
          ) : (
            <>
              <Star className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />
              <span>15 Stars</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
