import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Flame, Compass, Send, Zap, Lock, Sparkles, Check, HeartHandshake, History, Smile, X, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { StoreItem, User } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { fireHeartsExplosion, fireSuperMatchHearts } from '../utils/confetti.js';
import { BlindRevealCard } from './BlindRevealCard.js';
import { AnswerInput } from './AnswerInput.js';
import { TelegramStarIcon } from './TelegramStarIcon.js';
import { PackRouletteModal } from './PackRouletteModal.js';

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
  const [roulettePack, setRoulettePack] = useState<StoreItem | null>(null);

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
      openPackModal(item.id);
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
          if (isLocalDev) await api.mockPurchase(user.id, item.id, item.itemType);
          tg.haptic.notification('success');
          fireHeartsExplosion();
          setSuccessMessage(`Коллекция «${item.title}» активирована`);
          setTimeout(() => onRefresh(), 600);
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
        setErrorMessage(invoiceRes.error || 'Не удалось создать счёт. Попробуйте позже.');
      }
    } catch (err: any) {
      console.error('Purchase error:', err);
      tg.haptic.notification('error');
      setErrorMessage('Ошибка при открытии оплаты.');
    } finally {
      setLoadingItemId(null);
      setTimeout(() => {
        setSuccessMessage(null);
        setErrorMessage(null);
      }, 4500);
    }
  };

  const packs = items.filter((i) => i.itemType === 'pack');
  const customQuestionItem = items.find((i) => i.id === 'custom_question');
  const marathonItem = items.find((i) => i.id === 'marathon');

  return (
    <div className="w-full max-w-lg mx-auto px-4 pb-32 pt-2 flex flex-col gap-4">
      {/* Header */}
      <div className="px-1 pt-1">
        <h2 className="text-2xl font-bold text-white tracking-tight">
          Темы для разговоров
        </h2>
        <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
          Открывайте новые коллекции вопросов — доступ появляется сразу у обоих.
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

      {/* Secret Custom Question Feature Card */}
      {customQuestionItem && (
        <button
          onClick={onOpenCustomQuestion}
          className="liquid-glass-accent p-5 flex items-center justify-between gap-3 text-left hover:border-white/25 active:scale-[0.99] transition-all"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-white" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-sm text-white">Задать свой тайный вопрос</div>
              <div className="text-[11px] text-neutral-400 mt-0.5 line-clamp-2">
                Свой персональный вопрос партнёру со слепым ответом
              </div>
            </div>
          </div>
          <div className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-black text-xs font-semibold">
            <span>{customQuestionItem.starsAmount}</span>
            <TelegramStarIcon className="w-3.5 h-3.5" />
          </div>
        </button>
      )}

      {/* 2-Column Grid of Thematic Packs */}
      <div className="grid grid-cols-2 gap-3">
        {packs.map((item) => {
          const isPurchased = Boolean(item.isPurchased);
          const hasSpunDemo = Boolean(item.hasSpunDemo);
          const isLoading = loadingItemId === item.id;

          return (
            <div
              key={item.id}
              onClick={() => {
                if (isLoading) return;
                if (isPurchased) {
                  openPackModal(item.id);
                } else {
                  setRoulettePack(item);
                }
              }}
              className={`liquid-glass p-4 flex flex-col justify-between gap-3.5 cursor-pointer transition-all active:scale-[0.98] ${
                isPurchased ? 'border-white/25 bg-white/[0.06]' : 'hover:border-white/20'
              }`}
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center shrink-0">
                    {getItemIcon(item.icon)}
                  </div>
                  {!isPurchased && !hasSpunDemo && (
                    <span className="text-[9px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-300">
                      1 спин free
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-white leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-neutral-400 mt-1 line-clamp-3 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="pt-2.5 border-t border-white/8 flex items-center justify-between gap-1.5">
                {isPurchased ? (
                  <span className="w-full py-1.5 rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-1">
                    <span>Открыть</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </span>
                ) : (
                  <span className="w-full py-1.5 rounded-xl bg-white/[0.08] border border-white/14 text-white text-xs font-semibold flex items-center justify-center gap-1.5">
                    {isLoading ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>{hasSpunDemo ? `Купить · ${item.starsAmount}` : `Демо / ${item.starsAmount}`}</span>
                        <TelegramStarIcon className="w-3.5 h-3.5" />
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Marathon Skip Timer Card */}
      {marathonItem && (
        <div className="liquid-glass p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-semibold text-sm text-white">{marathonItem.title}</div>
            <div className="text-[11px] text-neutral-400 mt-0.5">
              Открыть новый вопрос дня без ожидания таймера
            </div>
          </div>
          <button
            onClick={() => handlePurchase(marathonItem)}
            disabled={loadingItemId === marathonItem.id}
            className="shrink-0 apple-btn-glass px-3.5 h-9 text-xs font-semibold gap-1.5"
          >
            {loadingItemId === marathonItem.id ? (
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>{marathonItem.starsAmount}</span>
                <TelegramStarIcon className="w-3.5 h-3.5" />
              </>
            )}
          </button>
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
                      {packData.isPurchased && (
                        <>
                          <button
                            onClick={() => {
                              const currentPack = packs.find((p) => p.id === activePackId);
                              if (currentPack) {
                                setActivePackId(null);
                                setPackData(null);
                                setRoulettePack(currentPack);
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-white/[0.06] border border-white/12 text-[11px] text-amber-300 font-medium"
                          >
                            Рулетка
                          </button>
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
                        </>
                      )}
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
                  partnerReaction={packData.partnerReaction}
                  onReact={async (reaction) => {
                    const res = await api.reactToAnswer(user.id, packData.question.id, reaction);
                    if (res.ok) {
                      setPackData((prev: any) => prev ? { ...prev, partnerReaction: reaction } : prev);
                    }
                  }}
                  onNudgePartner={() => api.nudgePartner(user.id)}
                />

                <AnswerInput
                  myAnswer={packData.myAnswer}
                  isRevealed={packData.isRevealed}
                  myReaction={packData.myReaction}
                  partnerName={partner?.first_name}
                  onSubmit={handlePackAnswer}
                  isLoading={packSubmitting}
                />
              </>
            )}
          </div>
        </div>,
        document.body
      )}

      <PackRouletteModal
        isOpen={Boolean(roulettePack)}
        onClose={() => setRoulettePack(null)}
        userId={user.id}
        pack={roulettePack}
        onOpenQuestion={(packId, orderNum) => openPackModal(packId, orderNum)}
        onBuyPack={(pack) => handlePurchase(pack)}
        onSpunDemo={() => onRefresh()}
      />
    </div>
  );
};
