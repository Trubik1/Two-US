import React from 'react';
import { Flame, Compass, HeartHandshake, History, Smile, Lock, MessageCircle } from 'lucide-react';
import { Question } from '../types.js';

interface DailyQuestionCardProps {
  question: Question;
  pairIndex: number;
}

export const DailyQuestionCard: React.FC<DailyQuestionCardProps> = ({ question, pairIndex }) => {
  const todayFormatted = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  const getPackIcon = () => {
    switch (question.pack_id) {
      case 'spicy_18':
        return <Flame className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />;
      case 'future_values':
      case 'future_money':
        return <Compass className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />;
      case 'psychology_deep':
        return <HeartHandshake className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />;
      case 'memories_early':
        return <History className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />;
      case 'fun_quirks':
        return <Smile className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />;
      case 'custom_secret':
        return <Lock className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />;
      default:
        return <MessageCircle className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />;
    }
  };

  return (
    <div className="liquid-glass-accent p-7 sm:p-8 relative overflow-hidden flex flex-col justify-between shadow-2xl">
      {/* Meta header */}
      <div className="flex items-center justify-between mb-4">
        <span className="glass-pill px-3 py-1 text-[11px] font-medium tracking-wide text-neutral-200 bg-white/[0.08] border border-white/14 flex items-center gap-1.5 shadow-sm">
          {getPackIcon()}
          <span>{question.pack_title || 'Вопрос дня'}</span>
        </span>

        <span className="text-[11px] font-medium text-neutral-400">
          {todayFormatted} · #{question.order_num || pairIndex}
        </span>
      </div>

      {/* Question prompt */}
      <h2 className="text-2xl sm:text-[27px] font-bold text-white tracking-tight leading-[1.32] my-2">
        {question.question_text}
      </h2>
    </div>
  );
};
