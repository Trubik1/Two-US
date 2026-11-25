import React, { useState } from 'react';
import { Flame, Compass, Send, Zap, Lock, Sparkles, Check, Star, HeartHandshake, History, Smile } from 'lucide-react';
import { StoreItem, User } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { fireHeartsExplosion } from '../utils/confetti.js';

interface StoreViewProps {
  user: User;
  items: StoreItem[];
  onRefresh: () => void;
  onOpenCustomQuestion: () => void;
}

export const StoreView: React.FC<StoreViewProps> = ({
  user,
  items,
  onRefresh,
  onOpenCustomQuestion,
}) => {
  const [loadingItemId, setLoadingItemId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

      {/* Grid of Store Items */}
      <div className="flex flex-col gap-3">
        {items.map((item) => {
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
                  <div className="inline-flex items-center gap-1 text-xs font-medium text-neutral-200">
                    <Check className="w-3.5 h-3.5 text-white" strokeWidth={1.5} />
                    <span>Доступно</span>
                  </div>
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
    </div>
  );
};
