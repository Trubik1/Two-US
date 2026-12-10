import React, { useState } from 'react';
import { Send, Check, Pencil } from 'lucide-react';
import { tg } from '../utils/telegram.js';
import { User } from '../types.js';
import { Avatar } from './Avatar.js';

interface AnswerInputProps {
  myAnswer: string | null;
  isRevealed?: boolean;
  myReaction?: string | null;
  partnerName?: string;
  user?: User | null;
  onSubmit: (text: string) => Promise<void>;
  isLoading?: boolean;
}

export const AnswerInput: React.FC<AnswerInputProps> = ({
  myAnswer,
  isRevealed = false,
  myReaction = null,
  partnerName,
  user,
  onSubmit,
  isLoading = false,
}) => {
  const [text, setText] = useState(myAnswer || '');
  const [isEditing, setIsEditing] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || isLoading) return;

    tg.haptic.impact('medium');
    await onSubmit(text.trim());
    setIsEditing(false);
  };

  // If already answered and not editing
  if (myAnswer && !isEditing) {
    return (
      <div className="liquid-glass-self p-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
            {user ? (
              <Avatar name={user.first_name} photoUrl={user.photo_url} size="sm" />
            ) : (
              <Check className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
            )}
            <span>Ваш ответ</span>
          </div>

          {!isRevealed && (
            <button
              onClick={() => {
                tg.haptic.selection();
                setIsEditing(true);
              }}
              className="flex items-center gap-1 text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Изменить</span>
            </button>
          )}
        </div>

        <p className="text-base text-neutral-100 font-normal leading-relaxed whitespace-pre-wrap pl-3.5 border-l-2 border-white/40 mt-2">
          {myAnswer}
        </p>

        {myReaction && (
          <div className="mt-4 pt-3 border-t border-white/8 flex items-center justify-between gap-2">
            <span className="text-[11px] text-neutral-400">
              {partnerName ? `${partnerName} отреагировал(а)` : 'Реакция партнёра'}
            </span>
            <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-white/12 border border-white/25 text-base shadow-sm animate-popIn">
              {myReaction}
            </span>
          </div>
        )}
      </div>
    );
  }

  // Input form
  return (
    <form onSubmit={handleSubmit} className="liquid-glass-self p-6 flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-neutral-300">
          Ваш ответ
        </label>
      </div>

      <div className="relative">
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Напишите свои мысли... Ответ будет виден только вашей половинке."
          className="w-full p-4 rounded-2xl bg-white/[0.04] border border-white/12 text-white placeholder-neutral-500 focus:outline-none focus:border-white/30 focus:ring-1 focus:ring-white/20 transition-all resize-none text-sm leading-relaxed"
          maxLength={400}
        />
      </div>

      <button
        type="submit"
        disabled={!text.trim() || isLoading}
        className="apple-btn-primary w-full disabled:opacity-35 disabled:cursor-not-allowed gap-2 text-sm font-semibold shadow-lg"
      >
        {isLoading ? (
          <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
        ) : (
          <>
            <Send className="w-4 h-4" strokeWidth={1.75} />
            <span>Отправить ответ</span>
          </>
        )}
      </button>
    </form>
  );
};
