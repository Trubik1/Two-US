import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Flame, Compass, Send, Zap, Lock, Sparkles, Check, Star, HeartHandshake, History, Smile, X, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { StoreItem, User } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { fireHeartsExplosion, fireSuperMatchHearts } from '../utils/confetti.js';
import { BlindRevealCard } from './BlindRevealCard.js';
import { AnswerInput } from './AnswerInput.js';

interface StoreViewProps {
  user: User;
  partner?: User | null;
  items: StoreItem[];
  onRefresh: () => void;
  onOpenCustomQuestion: () => void;
}

export const StoreView: React.FC<StoreViewProps> = ({
  user,
  partner = null,
  items,
  onRefresh,
  onOpenCustomQuestion,
}) => {
  const [loadingItemId, setLoadingItemId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [packData, setPackData] = useState<any>(null);
  const [packLoading, setPackLoading] = useState(false);
  const [packSubmitting, setPackSubmitting] = useState(false);

  const openPackModal = async (packId: string, orderNum?: number) => {
    setActivePackId(packId);
    setPackLoading(true);
    try {
      const res = await api.getPackQuestion(user.id, packId, orderNum);
      if (res.ok) {
        setPackData(res);
      } else {
        setErrorMessage(res.error || 'Не удалось открыть пак');
        setActivePackId(null);
      }
    } finally {
      setPackLoading(false);
    }
  };

  const handlePackAnswer = async (text: string) => {
    if (!packData?.question) return;
    setPackSubmitting(true);
    try {
      const res = await api.submitAnswer(user.id, packData.question.id, text);
      if (res.ok) {
        setPackData((prev: any) =>
          prev
            ? {
                ...prev,
                myAnswer: res.myAnswer,
                partnerAnswered: res.partnerAnswered,
                isRevealed: res.isRevealed,
                partnerAnswer: res.partnerAnswer,
              }
            : null
        );
        if (res.isRevealed) {
          tg.haptic.notification('success');
          if (res.partnerAnswer && text.trim().toLowerCase() === res.partnerAnswer.trim().toLowerCase()) {
            fireSuperMatchHearts();
          } else {
            fireHeartsExplosion();
          }
        }
      }
    } finally {
      setPackSubmitting(false);
    }
  };

  const getItemIcon = (iconName: string) => {
    switch (iconName) {
      case 'Flame':
        return <Flame className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
      case 'Compass':
        return <Compass className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
      case 'HeartHandshake':
        return <HeartHandshake className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
      case 'History':
        return <History className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
      case 'Smile':
        return <Smile className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
      case 'Send':
        return <Send className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
      case 'Zap':
        return <Zap className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
      case 'Lock':
        return <Lock className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
      default:
        return <Sparkles className="w-5 h-5 text-neutral-200" strokeWidth={1.5} />;
    }
  };

  const handlePurchase = async (item: StoreItem) => {
    if (item.isPurchased && item.itemType === 'pack') {
      return;
    }

    if (item.id === 'custom_question') {
      onOpenCustomQuestion();
      return;
    }

    tg.haptic.impact('medium');
    setLoadingItemId(item.id);
    setErrorMessage(null);

    const isLocalDev =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    try {
      const invoiceRes = await api.createInvoice(user.id, item.id, item.itemType);

      if (invoiceRes.ok && invoiceRes.invoiceLink) {
        const status = await tg.openInvoice(invoiceRes.invoiceLink);

        if (status === 'paid') {
          await api.mockPurchase(user.id, item.id, item.itemType);
          tg.haptic.notification('success');
          fireHeartsExplosion();
          setSuccessMessage(`Коллекция «${item.title}» активирована`);
          onRefresh();
        } else if (status === 'cancelled') {
          tg.haptic.notification('warning');
        } else {
          setErrorMessage('Оплата не была завершена.');
        }
      } else if (isLocalDev) {
        const mockRes = await api.mockPurchase(user.id, item.id, item.itemType);
        if (mockRes.ok) {
          tg.haptic.notification('success');
          fireHeartsExplosion();
          setSuccessMessage(`Коллекция «${item.title}» активирована (Dev)`);
          onRefresh();
        }
      } else {
        tg.haptic.notification('error');
        setErrorMessage(invoiceRes.error || 'Не удалось создать счёт Telegram Stars. Попробуйте позже.');
      }
    } catch (err: any) {
      console.error('Purchase error:', err);
      tg.haptic.notification('error');
      setErrorMessage('Ошибка при открытии оплаты Telegram Stars.');
    } finally {
      setLoadingItemId(null);
      setTimeout(() => {
        setSuccessMessage(null);
        setErrorMessage(null);
      }, 4500);
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto px-4 pb-32 pt-2 flex flex-col gap-4">
      {/* Store Header Banner */}
      <div className="liquid-glass-accent p-6 sm:p-7 relative overflow-hidden">
        <div className="flex items-center gap-2 mb-2">
          <span className="glass-pill px-3 py-1 text-[11px] font-medium text-neutral-200 flex items-center gap-1.5 shadow-sm">
            <Star className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />
            <span>Telegram Stars</span>
          </span>
        </div>

        <h2 className="text-2xl sm:text-[26px] font-semibold text-white tracking-tight">
          Коллекции тем
        </h2>
        <p className="text-xs text-neutral-300/80 mt-1.5 leading-relaxed">
          Тематические наборы для глубоких разговоров. Доступ активируется для обоих партнеров.
        </p>
      </div>

      {/* Success / Error alerts */}
      {successMessage && (
        <div className="liquid-glass p-4 bg-white/[0.08] border-white/20 flex items-center gap-2 text-xs font-medium text-neutral-200 animate-fadeIn">
          <Check className="w-4 h-4 text-white" strokeWidth={1.5} />
          <span>{successMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="liquid-glass p-4 bg-rose-500/10 border-rose-500/30 flex items-center gap-2 text-xs font-medium text-rose-300 animate-fadeIn">
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Section 1: Thematic Packs */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider px-1">
          Тематические наборы
        </h3>
        {items.filter((i) => i.itemType === 'pack').map((item) => {
          const isPurchased = item.isPurchased && item.itemType === 'pack';
          const isLoading = loadingItemId === item.id;

          return (
            <div
              key={item.id}
              className={`liquid-glass p-5 relative overflow-hidden flex flex-col justify-between gap-4 ${
                isPurchased
                  ? 'opacity-65 bg-white/[0.02]'
                  : 'hover:border-white/25'
              }`}
            >
              {/* Item Top row */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center shrink-0 shadow-sm">
                    {getItemIcon(item.icon)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-base text-white tracking-tight">
                        {item.title}
                      </h3>
                      {item.badge && (
                        <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-300 bg-white/[0.06] border border-white/[0.12] px-2 py-0.5 rounded-md">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-400 mt-1 leading-normal">
                      {item.description}
                    </p>
                  </div>
                </div>
              </div>

              {/* Item Bottom row: Price and Button */}
              <div className="flex items-center justify-between pt-3 border-t border-white/8">
                <div className="flex items-baseline gap-1.5">
                  <span className="flex items-center gap-1 font-semibold text-sm text-neutral-200">
                    <Star className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.5} />
                    {item.starsAmount} Stars
                  </span>
                </div>

                {isPurchased ? (
                  <button
                    onClick={() => openPackModal(item.id)}
                    className="apple-btn-primary px-4 h-9 text-xs font-semibold gap-1.5"
                  >
                    <span>Открыть вопросы</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                ) : (
                  <button
                    onClick={() => handlePurchase(item)}
                    disabled={isLoading}
                    className="apple-btn-glass px-4 h-9 text-xs font-semibold gap-1.5"
                  >
                    {isLoading ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <>
                        <span>Открыть за {item.starsAmount} Stars</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Section 2: Boosters & Secret Questions */}
      {items.some((i) => i.itemType !== 'pack') && (
        <div className="flex flex-col gap-3 mt-1">
          <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider px-1">
            Дополнительно
          </h3>
          {items.filter((i) => i.itemType !== 'pack').map((item) => {
            const isLoading = loadingItemId === item.id;
            return (
              <div
                key={item.id}
                className="liquid-glass p-5 relative overflow-hidden flex flex-col justify-between gap-4 hover:border-white/25"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center shrink-0 shadow-sm">
                      {getItemIcon(item.icon)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-base text-white tracking-tight">
                          {item.title}
                        </h3>
                        {item.badge && (
                          <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-300 bg-white/[0.06] border border-white/[0.12] px-2 py-0.5 rounded-md">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-400 mt-1 leading-normal">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-white/8">
                  <span className="flex items-center gap-1 font-semibold text-sm text-neutral-200">
                    <Star className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.5} />
                    {item.starsAmount} Stars
                  </span>
                  <button
                    onClick={() => handlePurchase(item)}
                    disabled={isLoading}
                    className="apple-btn-glass px-4 h-9 text-xs font-semibold gap-1.5"
                  >
                    {isLoading ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <span>{item.id === 'custom_question' ? 'Написать вопрос' : `Открыть за ${item.starsAmount} Stars`}</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pack Questions Modal (Portaled to body to avoid parent transform offset) */}
      {activePackId && createPortal(
        <div className="fixed inset-0 z-50 bg-[#08080A] flex flex-col animate-fadeIn">
          <header className="shrink-0 px-4 py-3.5 border-b border-white/10 bg-[#0D0D11]/95 backdrop-blur-xl flex items-center justify-between">
            <button
              onClick={() => {
                setActivePackId(null);
                setPackData(null);
              }}
              className="flex items-center gap-1.5 text-xs font-semibold text-neutral-300 hover:text-white py-1.5 px-2.5 rounded-xl bg-white/[0.06] border border-white/10"
            >
              <X className="w-4 h-4" />
              <span>Закрыть</span>
            </button>
            <span className="text-sm font-bold text-white truncate max-w-[180px]">
              {packData?.question?.pack_title || 'Коллекция тем'}
            </span>
            <span className="text-xs text-neutral-400 font-medium">
              {packData?.question ? `${packData.question.order_num} / ${packData.totalInPack}` : ''}
            </span>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-5 pb-16 max-w-lg w-full mx-auto flex flex-col gap-4">
            {packLoading || !packData?.question ? (
              <div className="flex justify-center py-20">
                <div className="w-7 h-7 border-2 border-white/20 border-t-white rounded-full animate-spin" />
              </div>
            ) : (
              <>
                <div className="liquid-glass-accent p-6 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span>Вопрос #{packData.question.order_num}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        disabled={packData.question.order_num <= 1}
                        onClick={() => openPackModal(activePackId, packData.question.order_num - 1)}
                        className="p-1.5 rounded-lg bg-white/[0.06] border border-white/12 text-white disabled:opacity-30"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        disabled={packData.question.order_num >= packData.totalInPack}
                        onClick={() => openPackModal(activePackId, packData.question.order_num + 1)}
                        className="p-1.5 rounded-lg bg-white/[0.06] border border-white/12 text-white disabled:opacity-30"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <h3 className="text-lg font-semibold text-white leading-snug">
                    {packData.question.question_text}
                  </h3>
                </div>

                <BlindRevealCard
                  partner={partner}
                  partnerAnswered={packData.partnerAnswered}
                  partnerAnswer={packData.partnerAnswer}
                  isRevealed={packData.isRevealed}
                  myAnswer={packData.myAnswer}
                  onNudgePartner={() => api.nudgePartner(user.id)}
                />

                <AnswerInput
                  myAnswer={packData.myAnswer}
                  isRevealed={packData.isRevealed}
                  onSubmit={handlePackAnswer}
                  isLoading={packSubmitting}
                />
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
