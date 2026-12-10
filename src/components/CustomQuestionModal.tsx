import React, { useState } from 'react';
import { X, Lock, Send } from 'lucide-react';
import { TelegramStarIcon } from './TelegramStarIcon.js';
import { User } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { fireSparkleHeart } from '../utils/confetti.js';

interface CustomQuestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  onQuestionSent: (message?: string) => void;
}

export const CustomQuestionModal: React.FC<CustomQuestionModalProps> = ({
  isOpen,
  onClose,
  user,
  onQuestionSent,
}) => {
  const [questionText, setQuestionText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);
    tg.haptic.impact('medium');

    const isLocalDev =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    try {
      const invoiceRes = await api.createInvoice(user.id, 'custom_question', 'custom_question');
      if (invoiceRes.ok && invoiceRes.invoiceLink) {
        const status = await tg.openInvoice(invoiceRes.invoiceLink);
        if (status !== 'paid') {
          setError('Оплата Stars была отменена');
          setIsSubmitting(false);
          return;
        }
      } else if (!isLocalDev) {
        setError(invoiceRes.error || 'Не удалось создать счёт Telegram Stars');
        setIsSubmitting(false);
        return;
      }

      const res = await api.submitCustomQuestion(user.id, questionText.trim());
      if (res.ok) {
        tg.haptic.notification('success');
        fireSparkleHeart();
        setQuestionText('');
        onQuestionSent(res.message);
        onClose();
      } else {
        setError(res.error || 'Ошибка отправки вопроса');
      }
    } catch (err: any) {
      setError(err.message || 'Ошибка отправки');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xl animate-fadeIn">
      <div className="liquid-glass w-full max-w-md p-6 sm:p-7 shadow-2xl relative border-white/10">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <div className="text-center flex flex-col items-center mb-5">
          <div className="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/[0.08] text-neutral-300 flex items-center justify-center mb-2.5">
            <Lock className="w-5 h-5" strokeWidth={1.5} />
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-300 mb-1 bg-white/[0.04] border border-white/[0.08] px-2.5 py-0.5 rounded-full">
            <TelegramStarIcon className="w-3.5 h-3.5" />
            <span>25 Stars</span>
          </div>

          <h3 className="text-xl font-semibold text-white tracking-tight mt-1">
            Тайный вопрос
          </h3>
          <p className="text-xs text-neutral-400 mt-1 max-w-xs leading-relaxed">
            Вопрос появится у партнера как официальный вопрос дня с взаимно запечатанным ответом.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <textarea
            rows={3}
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="Например: Какое наше совместное воспоминание греет тебя сильнее всего?"
            className="w-full p-4 rounded-xl bg-white/[0.03] border border-white/10 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-white/30 resize-none leading-relaxed"
            maxLength={300}
          />

          {error && <span className="text-xs text-red-400 text-center font-medium">{error}</span>}

          <button
            type="submit"
            disabled={!questionText.trim() || isSubmitting}
            className="apple-btn-primary w-full text-sm font-semibold gap-2 shadow-lg disabled:opacity-40"
          >
            {isSubmitting ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>
                <Send className="w-4 h-4" strokeWidth={1.75} />
                <span>Задать вопрос</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
