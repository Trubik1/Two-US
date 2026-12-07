import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import lottie, { AnimationItem } from 'lottie-web';
import { X } from 'lucide-react';
import { tg } from '../utils/telegram.js';
import mergedStreakData from '../assets/lottie/streak_merged.json';

interface StreakCelebrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  streak: number;
  partnerName?: string;
}

const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function getMoscowDayIndex(): number {
  const msk = new Date(Date.now() + 3 * 3600 * 1000);
  return (msk.getUTCDay() + 6) % 7;
}

function pluralDays(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день подряд';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня подряд';
  return 'дней подряд';
}

export const StreakCelebrationModal: React.FC<StreakCelebrationModalProps> = ({
  isOpen,
  onClose,
  streak,
  partnerName,
}) => {
  const [phase, setPhase] = useState<'dormant' | 'playing' | 'revealed' | 'extended'>('dormant');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<AnimationItem | null>(null);

  useEffect(() => {
    if (!isOpen || streak < 1) return;

    setPhase('dormant');

    if (containerRef.current) {
      animRef.current?.destroy();
      const anim = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop: false,
        autoplay: false,
        animationData: mergedStreakData,
      });
      anim.goToAndStop(15, true);
      anim.addEventListener('complete', () => {
        // Loop only the settled ❤️‍🔥 burning heart portion (frames 108..242)
        anim.loop = true;
        anim.playSegments([108, 242], true);
      });
      animRef.current = anim;
    }

    const tPlay = window.setTimeout(() => {
      setPhase('playing');
      tg.haptic.impact('medium');
      animRef.current?.goToAndPlay(0, true);
    }, 500);

    const tReveal = window.setTimeout(() => {
      setPhase('revealed');
      tg.haptic.impact('heavy');
    }, 1850);

    const tExtend = window.setTimeout(() => {
      setPhase('extended');
      tg.haptic.notification('success');
    }, 2450);

    return () => {
      window.clearTimeout(tPlay);
      window.clearTimeout(tReveal);
      window.clearTimeout(tExtend);
      animRef.current?.destroy();
      animRef.current = null;
    };
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const prevStreak = Math.max(0, streak - 1);
  const isDormant = phase === 'dormant';
  const isRevealed = phase === 'revealed' || phase === 'extended';
  const isExtended = phase === 'extended';

  const todayIdx = getMoscowDayIndex();
  const activeStartIdx = Math.max(0, todayIdx - (streak - 1));
  const preExtendCount = Math.max(0, todayIdx - activeStartIdx);
  const fullCount = todayIdx - activeStartIdx + 1;
  const pillCols = isExtended ? fullCount : preExtendCount;

  const colW = 44;
  const circleSize = 32;
  const padX = (colW - circleSize) / 2;
  const pillLeft = activeStartIdx * colW + padX;
  const pillWidth = pillCols > 0 ? pillCols * colW - padX * 2 : 0;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Серия дней подряд"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 bg-[#0A0E12] animate-fadeIn select-none"
    >
      {/* Top Close */}
      <div className="w-full max-w-sm flex justify-end">
        <button
          onClick={onClose}
          className="p-2 rounded-full text-neutral-500 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Center Stage */}
      <div className="w-full max-w-sm flex flex-col items-center text-center">
        <div className="relative w-44 h-44 flex items-center justify-center">
          <div
            className="absolute w-36 h-36 rounded-full pointer-events-none transition-all duration-700"
            style={{
              background: isRevealed
                ? 'radial-gradient(circle, rgba(255,68,92,0.28) 0%, rgba(255,150,0,0.14) 48%, transparent 72%)'
                : 'radial-gradient(circle, rgba(255,150,0,0.26) 0%, rgba(255,75,75,0.08) 48%, transparent 72%)',
              opacity: isDormant ? 0 : 1,
            }}
          />

          <div
            ref={containerRef}
            className="w-40 h-40 transition-all duration-500"
            style={{
              filter: isDormant ? 'grayscale(1) brightness(0.5)' : 'grayscale(0) brightness(1)',
              transform: isDormant ? 'scale(0.9)' : 'scale(1)',
            }}
          />
        </div>

        {/* Big Counter */}
        <div className="mt-1 flex flex-col items-center">
          <div
            key={isRevealed ? 'lit' : 'dim'}
            className={`text-[72px] leading-none font-black tracking-tight tabular-nums ${
              isRevealed ? 'text-[#FF9600] animate-duo-num-pop' : 'text-[#37464F]'
            }`}
          >
            {isRevealed ? streak : prevStreak}
          </div>

          <div
            className="mt-1.5 text-xl font-extrabold tracking-tight transition-all duration-400"
            style={{
              color: '#FF7B3B',
              opacity: isRevealed ? 1 : 0,
              transform: isRevealed ? 'translateY(0)' : 'translateY(8px)',
            }}
          >
            {pluralDays(streak)}
          </div>
        </div>

        {/* 7-Day Weekly Bar */}
        <div
          className="mt-7 flex flex-col items-center transition-all duration-400"
          style={{
            opacity: isRevealed ? 1 : 0,
            transform: isRevealed ? 'translateY(0)' : 'translateY(14px)',
          }}
        >
          <div style={{ width: `${7 * colW}px` }}>
            <div className="grid grid-cols-7 mb-2.5">
              {WEEK_DAYS.map((label, idx) => {
                const isToday = idx === todayIdx;
                return (
                  <span
                    key={label}
                    className="text-xs font-bold text-center transition-colors duration-300"
                    style={{
                      color: isToday && isExtended ? '#FF8B1A' : isToday ? '#E5E7EB' : '#8B95A1',
                    }}
                  >
                    {label}
                  </span>
                );
              })}
            </div>

            <div className="relative h-8 grid grid-cols-7 items-center">
              {pillCols > 0 && (
                <div
                  className="absolute top-0 h-8 rounded-full border-2 border-[#FFD900] pointer-events-none"
                  style={{
                    left: `${pillLeft}px`,
                    width: `${pillWidth}px`,
                    background: 'linear-gradient(90deg, #FF7B3B 0%, #FFC800 100%)',
                    transition: 'width 520ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                  }}
                />
              )}

              {WEEK_DAYS.map((label, idx) => {
                const isPastLit = idx < todayIdx && idx >= activeStartIdx;
                const isTodayLit = idx === todayIdx && isExtended;
                const isLit = isPastLit || isTodayLit;

                return (
                  <div key={label} className="relative z-10 flex items-center justify-center">
                    {idx === todayIdx && isExtended && (
                      <div className="absolute w-8 h-8 rounded-full border-2 border-[#FFC800] animate-duo-splash pointer-events-none" />
                    )}
                    {isLit ? (
                      <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none">
                        <path
                          d="M4 10.5L8 14.5L16 6"
                          stroke="#0A0E12"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#2B343E]" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Subtitle */}
        <p
          className="mt-6 text-sm text-neutral-300 leading-relaxed max-w-[260px] transition-all duration-400"
          style={{
            opacity: isRevealed ? 1 : 0,
            transform: isRevealed ? 'translateY(0)' : 'translateY(10px)',
          }}
        >
          {partnerName
            ? `Отличная серия с ${partnerName}! Заходите каждый день, чтобы не потерять огонёк.`
            : 'Отличная серия! Заходите каждый день, чтобы не потерять огонёк.'}
        </p>
      </div>

      {/* Bottom CTA */}
      <div
        className="w-full max-w-sm transition-all duration-400"
        style={{
          opacity: isRevealed ? 1 : 0,
          transform: isRevealed ? 'translateY(0)' : 'translateY(12px)',
        }}
      >
        <button
          onClick={onClose}
          className="w-full py-3.5 rounded-2xl bg-[#FF9600] hover:bg-[#FFA41F] active:scale-[0.99] text-[#0A0E12] font-extrabold text-sm tracking-wide uppercase shadow-lg transition-all"
        >
          Продолжить
        </button>
      </div>
    </div>,
    document.body
  );
};
