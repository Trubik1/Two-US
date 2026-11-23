import React, { useState } from 'react';
import { Send, Check, Pencil } from 'lucide-react';
import { tg } from '../utils/telegram.js';

interface AnswerInputProps {
  myAnswer: string | null;
  onSubmit: (text: string) => Promise<void>;
  isLoading?: boolean;
}

export const AnswerInput: React.FC<AnswerInputProps> = ({ myAnswer, onSubmit, isLoading = false }) => {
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
      <div className="liquid-glass p-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-200">
            <Check className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
            <span>Ваш ответ зафиксирован</span>
          </div>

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
        </div>

        <p className="text-base text-neutral-100 font-normal leading-relaxed whitespace-pre-wrap pl-3.5 border-l-2 border-white/40 my-2">
          {myAnswer}
        </p>

        <div className="mt-3 pt-2 text-[11px] text-neutral-400 border-t border-white/5">
          <span>Партнер увидит ответ синхронно, как только ответит сам</span>
        </div>
      </div>
    );
  }

  // Input form
  return (
    <form onSubmit={handleSubmit} className="liquid-glass p-6 flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-neutral-300">
          Ваш ответ
        </label>
        <span className="text-[11px] text-neutral-500">
          {text.length} симв.
        </span>
      </div>

      <div className="relative">
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Напишите свои мысли... Ответ будет виден только вашей половинке."
          className="w-full p-4 rounded-2xl bg-white/[0.04] border border-white/12 text-white placeholder-neutral-500 focus:outline-none focus:border-white/30 focus:ring-1 focus:ring-white/20 transition-all resize-none text-sm leading-relaxed"
          maxLength={1000}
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
