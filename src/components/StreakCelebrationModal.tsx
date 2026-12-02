import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import lottie, { AnimationItem } from 'lottie-web';
import { X } from 'lucide-react';
import { tg } from '../utils/telegram.js';
import flameData from '../assets/lottie/emoji_5424972470023104089.json';
import heartOnFireData from '../assets/lottie/emoji_4981422895193393494.json';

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
  const [phase, setPhase] = useState<'dormant' | 'flame' | 'heart' | 'extended'>('dormant');
  const flameContainerRef = useRef<HTMLDivElement | null>(null);
  const heartContainerRef = useRef<HTMLDivElement | null>(null);
  const flameAnimRef = useRef<AnimationItem | null>(null);
  const heartAnimRef = useRef<AnimationItem | null>(null);

  useEffect(() => {
    if (!isOpen || streak < 1) return;

    setPhase('dormant');

    if (flameContainerRef.current) {
      flameAnimRef.current?.destroy();
      flameAnimRef.current = lottie.loadAnimation({
        container: flameContainerRef.current,
        renderer: 'svg',
        loop: true,
        autoplay: false,
        animationData: flameData,
      });
      flameAnimRef.current.goToAndStop(20, true);
    }

    if (heartContainerRef.current) {
      heartAnimRef.current?.destroy();
      heartAnimRef.current = lottie.loadAnimation({
        container: heartContainerRef.current,
        renderer: 'svg',
        loop: true,
        autoplay: false,
        animationData: heartOnFireData,
      });
      heartAnimRef.current.goToAndStop(0, true);
    }

    // Phase 1 -> 2 (550ms): Grey flame ignites into vivid 🔥
    const tFlame = window.setTimeout(() => {
      setPhase('flame');
      tg.haptic.impact('medium');
      flameAnimRef.current?.setSpeed(1.2);
      flameAnimRef.current?.goToAndPlay(0, true);
    }, 550);

    // Phase 2 -> 3 (1350ms): 🔥 blooms into ❤️‍🔥 burning heart + counter pops
    const tHeart = window.setTimeout(() => {
      setPhase('heart');
      tg.haptic.impact('heavy');
      heartAnimRef.current?.goToAndPlay(0, true);
    }, 1350);

    // Phase 3 -> 4 (2100ms): Week capsule extends onto Today
    const tExtend = window.setTimeout(() => {
      setPhase('extended');
      tg.haptic.notification('success');
    }, 2100);

    return () => {
      window.clearTimeout(tFlame);
      window.clearTimeout(tHeart);
      window.clearTimeout(tExtend);
      flameAnimRef.current?.destroy();
      heartAnimRef.current?.destroy();
      flameAnimRef.current = null;
      heartAnimRef.current = null;
    };
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const prevStreak = Math.max(0, streak - 1);
  const isDormant = phase === 'dormant';
  const isFlame = phase === 'flame';
  const isHeart = phase === 'heart' || phase === 'extended';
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
        {/* Layered 60FPS TGS Lottie Morph: Grey 🔥 -> Lit 🔥 -> ❤️‍🔥 Heart on Fire */}
        <div className="relative w-44 h-44 flex items-center justify-center">
          {/* Warm Glow Halo */}
          <div
            className="absolute w-36 h-36 rounded-full pointer-events-none transition-all duration-700"
            style={{
              background: isHeart
                ? 'radial-gradient(circle, rgba(255,68,92,0.30) 0%, rgba(255,150,0,0.14) 48%, transparent 72%)'
                : 'radial-gradient(circle, rgba(255,150,0,0.28) 0%, rgba(255,75,75,0.08) 48%, transparent 72%)',
              opacity: isDormant ? 0 : 1,
            }}
          />

          {/* Layer 1: 🔥 Flame (Dormant Grey -> Lit Color -> Blooms Out) */}
          <div
            ref={flameContainerRef}
            className="absolute w-36 h-36 transition-all"
            style={{
              filter: isDormant ? 'grayscale(1) brightness(0.5)' : 'grayscale(0) brightness(1)',
              opacity: isHeart ? 0 : 1,
              transform: isDormant
                ? 'scale(0.88)'
                : isFlame
                  ? 'scale(1.06)'
                  : 'scale(1.26)',
              transitionDuration: isHeart ? '420ms' : '550ms',
              transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          />

          {/* Layer 2: ❤️‍🔥 Heart on Fire (Blooms out from inside the flame) */}
          <div
            ref={heartContainerRef}
            className="absolute w-40 h-40 transition-all"
            style={{
              opacity: isHeart ? 1 : 0,
              transform: isHeart ? 'scale(1)' : 'scale(0.58)',
              transitionDuration: '520ms',
              transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          />
        </div>

        {/* Big Counter */}
        <div className="mt-1 flex flex-col items-center">
          <div
            key={isHeart ? 'lit' : 'dim'}
            className={`text-[72px] leading-none font-black tracking-tight tabular-nums ${
              isHeart ? 'text-[#FF9600] animate-duo-num-pop' : 'text-[#37464F]'
            }`}
          >
            {isHeart ? streak : prevStreak}
          </div>

          <div
            className="mt-1.5 text-xl font-extrabold tracking-tight transition-all duration-400"
            style={{
              color: '#FF7B3B',
              opacity: isHeart ? 1 : 0,
              transform: isHeart ? 'translateY(0)' : 'translateY(8px)',
            }}
          >
            {pluralDays(streak)}
          </div>
        </div>

        {/* 7-Day Weekly Bar — Exact 32px circles + 32px continuous pill */}
        <div
          className="mt-7 flex flex-col items-center transition-all duration-400"
          style={{
            opacity: isHeart ? 1 : 0,
            transform: isHeart ? 'translateY(0)' : 'translateY(14px)',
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
            opacity: isHeart ? 1 : 0,
            transform: isHeart ? 'translateY(0)' : 'translateY(10px)',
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
          opacity: isHeart ? 1 : 0,
          transform: isHeart ? 'translateY(0)' : 'translateY(12px)',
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
