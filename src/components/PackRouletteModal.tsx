import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Sparkles, Lock, Play, ArrowRight } from 'lucide-react';
import { StoreItem } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { TelegramStarIcon } from './TelegramStarIcon.js';

interface PackRouletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: number;
  pack: StoreItem | null;
  onOpenQuestion: (packId: string, orderNum: number) => void;
  onBuyPack: (pack: StoreItem) => void;
  onSpunDemo?: () => void;
}

const CARD_WIDTH = 164;
const CARD_GAP = 10;
const STEP = CARD_WIDTH + CARD_GAP;
const WIN_INDEX = 19;

export const PackRouletteModal: React.FC<PackRouletteModalProps> = ({
  isOpen,
  onClose,
  userId,
  pack,
  onOpenQuestion,
  onBuyPack,
  onSpunDemo,
}) => {
  const [phase, setPhase] = useState<'ready' | 'spinning' | 'landed' | 'completed' | 'error'>('ready');
  const [reelItems, setReelItems] = useState<Array<{ id: number; question_text: string; order_num: number }>>([]);
  const [landedQuestion, setLandedQuestion] = useState<any>(null);
  const [isDemo, setIsDemo] = useState(true);
  const [alreadySpun, setAlreadySpun] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [translateX, setTranslateX] = useState(0);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen || !pack) return;
    setPhase('ready');
    setReelItems([]);
    setLandedQuestion(null);
    setAlreadySpun(false);
    setErrorText(null);
    setTranslateX(0);

    // If demo was already spun, load immediately without re-spinning
    if (!pack.isPurchased && pack.hasSpunDemo) {
      startSpin();
    }

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [isOpen, pack?.id]);

  const startSpin = async () => {
    if (!pack) return;
    tg.haptic.impact('medium');
    setErrorText(null);
    const res = await api.spinPack(userId, pack.id);
    if (!res.ok) {
      setErrorText(res.error || 'Не удалось запустить рулетку');
      setPhase('error');
      return;
    }

    setIsDemo(Boolean(res.isDemo));
    setAlreadySpun(Boolean(res.alreadySpun));

    if (res.allCompleted) {
      setPhase('completed');
      return;
    }

    if (res.alreadySpun || !res.reelItems?.length) {
      setLandedQuestion(res.question);
      setPhase('landed');
      return;
    }

    setReelItems(res.reelItems);
    setLandedQuestion(res.question);
    setTranslateX(0);
    setPhase('spinning');

    if (res.isDemo && onSpunDemo) {
      onSpunDemo();
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const viewportW = viewportRef.current?.clientWidth || 340;
        const centerOffset = viewportW / 2 - CARD_WIDTH / 2;
        const jitter = Math.floor((Math.random() - 0.5) * 28);
        const target = -(WIN_INDEX * STEP - centerOffset + jitter);
        setTranslateX(target);
      });
    });

    timerRef.current = window.setTimeout(() => {
      tg.haptic.notification('success');
      setPhase('landed');
    }, 3650);
  };

  if (!isOpen || !pack) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fadeIn">
      <div className="liquid-glass w-full max-w-md p-5 sm:p-6 shadow-2xl relative flex flex-col gap-4 border border-white/15">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pr-8">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>{pack.isPurchased ? 'Случайный вопрос пака' : '1 бесплатный демо-спин'}</span>
          </div>
          <h3 className="text-lg font-bold text-white mt-1">{pack.title}</h3>
          <p className="text-xs text-neutral-400 mt-0.5">{pack.description}</p>
        </div>

        {/* CS-Case Horizontal Roulette Viewport */}
        {(phase === 'spinning' || (phase === 'landed' && reelItems.length > 0)) && (
          <div
            ref={viewportRef}
            className="relative w-full h-32 rounded-2xl bg-black/60 border border-white/12 overflow-hidden flex items-center"
          >
            {/* Center Pointer Line */}
            <div className="absolute left-1/2 top-0 bottom-0 -translate-x-1/2 w-[2px] bg-amber-300/90 z-20 shadow-[0_0_12px_rgba(252,211,77,0.7)]" />
            <div className="absolute left-0 top-0 bottom-0 w-10 bg-gradient-to-r from-[#08080A] to-transparent z-10 pointer-events-none" />
            <div className="absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[#08080A] to-transparent z-10 pointer-events-none" />

            <div
              className="flex items-center"
              style={{
                gap: `${CARD_GAP}px`,
                transform: `translate3d(${translateX}px, 0, 0)`,
                transition: phase === 'spinning' ? 'transform 3500ms cubic-bezier(0.08, 0.88, 0.14, 1)' : 'none',
              }}
            >
              {reelItems.map((item, idx) => {
                const isWinner = phase === 'landed' && idx === WIN_INDEX;
                return (
                  <div
                    key={`${item.id}_${idx}`}
                    style={{ width: `${CARD_WIDTH}px` }}
                    className={`shrink-0 h-24 rounded-xl p-3 flex flex-col justify-between border transition-colors ${
                      isWinner
                        ? 'bg-white/14 border-amber-300/60 shadow-lg'
                        : 'bg-white/[0.04] border-white/10'
                    }`}
                  >
                    <span className="text-[10px] font-semibold text-neutral-400">
                      Вопрос #{item.order_num}
                    </span>
                    <p className="text-[11px] text-neutral-100 leading-snug line-clamp-3">
                      {item.question_text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {phase === 'ready' && (
          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/12 flex items-center justify-center">
              <Play className="w-5 h-5 text-white ml-0.5" />
            </div>
            <p className="text-xs text-neutral-300 leading-relaxed max-w-xs">
              {pack.isPurchased
                ? 'Вытяните случайный неотвеченный вопрос из этого пака — повторов не будет.'
                : 'Крутите рулетку и откройте 1 случайный вопрос для вашей пары бесплатно.'}
            </p>
            <button
              onClick={startSpin}
              className="w-full apple-btn-primary py-3 text-xs font-semibold"
            >
              {pack.isPurchased ? 'Крутить рулетку' : 'Испытать бесплатно (1 раз)'}
            </button>
          </div>
        )}

        {phase === 'landed' && landedQuestion && (
          <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/15 flex flex-col gap-3 animate-fadeIn">
            <div className="flex items-center justify-between text-[11px] text-neutral-400">
              <span>{alreadySpun ? 'Ваш демо-вопрос пака' : `Выпал вопрос #${landedQuestion.order_num}`}</span>
              {isDemo && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-300 font-semibold">
                  Демо 1/1
                </span>
              )}
            </div>
            <p className="text-sm font-semibold text-white leading-snug">
              {landedQuestion.question_text}
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                onClick={() => {
                  onClose();
                  onOpenQuestion(pack.id, landedQuestion.order_num);
                }}
                className="w-full apple-btn-primary py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <span>Ответить вместе</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {!pack.isPurchased && (
                <button
                  onClick={() => {
                    onClose();
                    onBuyPack(pack);
                  }}
                  className="w-full py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Открыть весь пак за {pack.starsAmount}</span>
                  <TelegramStarIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {phase === 'completed' && (
          <div className="p-5 rounded-2xl bg-white/[0.04] border border-white/12 text-center flex flex-col gap-3">
            <p className="text-sm font-semibold text-white">Вы ответили на все вопросы этого пака!</p>
            <button
              onClick={() => {
                onClose();
                onOpenQuestion(pack.id, 1);
              }}
              className="w-full apple-btn-primary py-2.5 text-xs font-semibold"
            >
              Смотреть вопросы пака
            </button>
          </div>
        )}

        {phase === 'error' && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 text-center">
            {errorText}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
