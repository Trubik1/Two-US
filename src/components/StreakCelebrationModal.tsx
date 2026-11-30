import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { tg } from '../utils/telegram.js';

interface StreakCelebrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  streak: number;
  partnerName?: string;
}

const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

type DuoStage = 'dormant' | 'ball' | 'droplet' | 'flame' | 'extended' | 'settled';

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
  const [stage, setStage] = useState<DuoStage>('dormant');

  useEffect(() => {
    if (!isOpen || streak < 1) return;

    setStage('dormant');

    // ~4.1s rich Duolingo sequence: Dormant (0.65s) -> Ball (0.6s) -> Droplet Leap (0.8s) -> Flame Land (0.9s) -> Pill Extend
    const tBall = window.setTimeout(() => {
      setStage('ball');
      tg.haptic.impact('light');
    }, 650);

    const tDroplet = window.setTimeout(() => {
      setStage('droplet');
      tg.haptic.impact('medium');
    }, 1250);

    const tFlame = window.setTimeout(() => {
      setStage('flame');
      tg.haptic.impact('heavy');
    }, 2050);

    const tExtend = window.setTimeout(() => {
      setStage('extended');
      tg.haptic.notification('success');
    }, 2950);

    const tSettled = window.setTimeout(() => {
      setStage('settled');
    }, 3950);

    return () => {
      window.clearTimeout(tBall);
      window.clearTimeout(tDroplet);
      window.clearTimeout(tFlame);
      window.clearTimeout(tExtend);
      window.clearTimeout(tSettled);
    };
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const prevStreak = Math.max(0, streak - 1);
  const isDormant = stage === 'dormant';
  const isBall = stage === 'ball';
  const isDroplet = stage === 'droplet';
  const isFlame = stage === 'flame' || stage === 'extended' || stage === 'settled';
  const isExtended = stage === 'extended' || stage === 'settled';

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
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 bg-[#0A0E12] animate-fadeIn select-none">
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
        {/* Morphing Stage: Grey Flame -> Glowing Ball -> Rising Droplet + Tail -> Full Flame */}
        <div className="relative w-44 h-48 flex items-center justify-center">
          {/* Warm Glow Halo behind Flame */}
          <div
            className="absolute w-36 h-36 rounded-full pointer-events-none transition-all duration-700"
            style={{
              background: 'radial-gradient(circle, rgba(255,150,0,0.32) 0%, rgba(255,75,75,0.08) 48%, transparent 72%)',
              opacity: isFlame ? 1 : isBall || isDroplet ? 0.45 : 0,
              transform: isBall ? 'scale(0.65)' : 'scale(1)',
            }}
          />

          {/* Floor shadow */}
          <div
            className="absolute bottom-3 w-22 h-4 rounded-full bg-black/55 transition-transform duration-500"
            style={{
              transform: isBall ? 'scaleX(0.75)' : isDroplet ? 'scaleX(0.45)' : 'scaleX(1)',
            }}
          />

          {/* Curved Golden Flame Tail during Droplet Launch */}
          {isDroplet && (
            <svg viewBox="0 0 120 140" className="absolute w-32 h-36 pointer-events-none animate-duo-tail">
              <path
                d="M72 48C86 72 82 104 60 122C68 98 68 74 56 54C62 50 67 48 72 48Z"
                fill="#FFC800"
              />
              <path
                d="M44 64C40 82 44 102 52 114C46 98 46 80 50 66Z"
                fill="#FF9600"
                opacity="0.8"
              />
            </svg>
          )}

          {/* Soft Embers after Flame Bloom */}
          {stage === 'flame' && (
            <div className="absolute inset-0 pointer-events-none">
              <span className="absolute left-[34%] top-[24%] w-2 h-2 rounded-full bg-[#FFC800] animate-duo-ember" />
              <span
                className="absolute left-[64%] top-[20%] w-2 h-2 rounded-full bg-[#FF4B4B] animate-duo-ember"
                style={{ animationDelay: '120ms' }}
              />
              <span
                className="absolute left-[49%] top-[12%] w-2.5 h-2.5 rounded-full bg-[#FFC800] animate-duo-ember"
                style={{ animationDelay: '220ms' }}
              />
            </div>
          )}

          {/* 1. Dormant Grey Flame (0 - 650ms) */}
          <div
            className="absolute w-28 h-32 transition-all duration-400"
            style={{
              opacity: isDormant ? 1 : 0,
              transform: isDormant ? 'scale(1)' : 'scale(0.55) translateY(14px)',
              transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
            }}
          >
            <svg viewBox="0 0 120 140" className="w-full h-full">
              <path
                d="M64 10C78 24 98 48 98 80C98 110 81 128 60 128C37 128 22 109 22 81C22 61 32 45 38 39C40 48 45 53 51 50C47 36 54 20 64 10Z"
                fill="#4B5963"
              />
              <path
                d="M60 72C68 79 77 90 77 104C77 115 69 123 59 123C49 123 42 115 42 105C42 92 52 80 60 72Z"
                fill="#37464F"
              />
            </svg>
          </div>

          {/* 2. Glowing Ember Ball -> Rising Fiery Droplet (650ms - 2050ms) */}
          <div
            className="absolute flex items-center justify-center transition-all"
            style={{
              opacity: isBall || isDroplet ? 1 : 0,
              transform: isBall
                ? 'translateY(18px) scale(1)'
                : isDroplet
                  ? 'translateY(-72px) scale(0.92)'
                  : isFlame
                    ? 'translateY(0px) scale(1.2)'
                    : 'translateY(18px) scale(0.4)',
              transitionDuration: isDroplet ? '720ms' : '420ms',
              transitionTimingFunction: isDroplet
                ? 'cubic-bezier(0.16, 1, 0.3, 1)'
                : 'cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            {isDroplet ? (
              /* Rising Fiery Droplet ("Капелька") */
              <svg viewBox="0 0 64 80" className="w-14 h-16">
                <defs>
                  <linearGradient id="dropletGrad" x1="32" y1="6" x2="32" y2="74" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FF4B4B" />
                    <stop offset="65%" stopColor="#FF9600" />
                    <stop offset="100%" stopColor="#FFC800" />
                  </linearGradient>
                </defs>
                <path
                  d="M32 6C32 6 56 34 56 50C56 64 45 74 32 74C19 74 8 64 8 50C8 34 32 6 32 6Z"
                  fill="url(#dropletGrad)"
                />
                <path
                  d="M32 34C32 34 43 46 43 54C43 60 38 65 32 65C26 65 21 60 21 54C21 46 32 34 32 34Z"
                  fill="#FFFFFF"
                />
              </svg>
            ) : (
              /* Glowing Charge Ball ("Шарик") */
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center shadow-[0_0_28px_rgba(255,150,0,0.65)]"
                style={{
                  background: 'radial-gradient(circle at 35% 35%, #FFF4B8 0%, #FFC800 35%, #FF6B00 80%, #FF4B4B 100%)',
                }}
              >
                <div className="w-6 h-6 rounded-full bg-white/90 blur-[1px]" />
              </div>
            )}
          </div>

          {/* 3. Full 3-Layer Duolingo Flame Bloom (2050ms+) */}
          <div
            className="absolute w-32 h-36 transition-all duration-500"
            style={{
              opacity: isFlame ? 1 : 0,
              transform: isFlame ? 'scale(1) translateY(0)' : 'scale(0.45) translateY(-30px)',
              transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            <svg viewBox="0 0 120 140" className={`w-full h-full ${isFlame ? 'animate-duo-lick' : ''}`}>
              <defs>
                <linearGradient id="duoInnerGrad4" x1="60" y1="36" x2="60" y2="122" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FF4B4B" />
                  <stop offset="100%" stopColor="#FF9600" />
                </linearGradient>
              </defs>
              <path
                d="M64 10C78 24 98 48 98 80C98 110 81 128 60 128C37 128 22 109 22 81C22 61 32 45 38 39C40 48 45 53 51 50C47 36 54 20 64 10Z"
                fill="#FFC800"
              />
              <path
                d="M62 36C74 49 87 65 87 86C87 108 75 122 60 122C43 122 33 108 33 87C33 74 40 63 45 58C46 64 50 68 55 66C52 55 56 44 62 36Z"
                fill="url(#duoInnerGrad4)"
              />
              <path
                d="M60 77C66 83 73 92 73 103C73 113 67 119 59 119C51 119 46 113 46 104C46 93 54 83 60 77Z"
                fill="#FFFFFF"
              />
            </svg>
          </div>
        </div>

        {/* Big Counter */}
        <div className="mt-1 flex flex-col items-center">
          <div
            key={isFlame ? 'lit' : 'dim'}
            className={`text-[72px] leading-none font-black tracking-tight tabular-nums ${
              isFlame ? 'text-[#FF9600] animate-duo-num-pop' : 'text-[#37464F]'
            }`}
          >
            {isFlame ? streak : prevStreak}
          </div>

          <div
            className="mt-1.5 text-xl font-extrabold tracking-tight transition-all duration-400"
            style={{
              color: '#FF7B3B',
              opacity: isFlame ? 1 : 0,
              transform: isFlame ? 'translateY(0)' : 'translateY(8px)',
            }}
          >
            {pluralDays(streak)}
          </div>
        </div>

        {/* 7-Day Weekly Bar — Exact 32px circles + 32px continuous pill */}
        <div
          className="mt-7 flex flex-col items-center transition-all duration-400"
          style={{
            opacity: isFlame ? 1 : 0,
            transform: isFlame ? 'translateY(0)' : 'translateY(14px)',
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
                    {idx === todayIdx && stage === 'extended' && (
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
            opacity: isFlame ? 1 : 0,
            transform: isFlame ? 'translateY(0)' : 'translateY(10px)',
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
          opacity: isFlame ? 1 : 0,
          transform: isFlame ? 'translateY(0)' : 'translateY(12px)',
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
