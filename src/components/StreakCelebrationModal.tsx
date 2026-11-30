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
  const [phase, setPhase] = useState<'animating' | 'revealed' | 'extended'>('animating');

  useEffect(() => {
    if (!isOpen || streak < 1) return;

    setPhase('animating');

    const tSquash = window.setTimeout(() => tg.haptic.impact('light'), 240);
    const tLand = window.setTimeout(() => {
      setPhase('revealed');
      tg.haptic.impact('heavy');
    }, 680);
    const tExtend = window.setTimeout(() => {
      setPhase('extended');
      tg.haptic.notification('success');
    }, 1180);

    return () => {
      window.clearTimeout(tSquash);
      window.clearTimeout(tLand);
      window.clearTimeout(tExtend);
    };
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const prevStreak = Math.max(0, streak - 1);
  const isRevealed = phase === 'revealed' || phase === 'extended';
  const isExtended = phase === 'extended';

  const todayIdx = getMoscowDayIndex();
  const activeStartIdx = Math.max(0, todayIdx - (streak - 1));
  const preExtendCount = Math.max(0, todayIdx - activeStartIdx);
  const fullCount = todayIdx - activeStartIdx + 1;
  const pillCols = isExtended ? fullCount : preExtendCount;

  // Exact 32px circle geometry inside 7 equal 44px columns (7 * 44 = 308px)
  const colW = 44;
  const circleSize = 32;
  const padX = (colW - circleSize) / 2; // 6px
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
        {/* Smooth 60fps Flame Stage */}
        <div className="relative w-40 h-44 flex items-center justify-center">
          {/* Floor shadow */}
          <div className="absolute bottom-3 w-20 h-4 rounded-full bg-black/55" />

          {/* Sparks on landing */}
          {isRevealed && (
            <svg
              viewBox="0 0 160 160"
              className="absolute -top-3 w-40 h-40 pointer-events-none transition-opacity duration-500"
              style={{ opacity: isExtended ? 0 : 1 }}
            >
              <line x1="42" y1="54" x2="31" y2="36" stroke="#FFC800" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="80" y1="30" x2="80" y2="12" stroke="#FFC800" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="118" y1="54" x2="129" y2="36" stroke="#FFC800" strokeWidth="3.5" strokeLinecap="round" />
              <rect x="46" y="24" width="7" height="7" rx="1.5" fill="#FF4B4B" transform="rotate(24 49 27)" />
              <rect x="108" y="22" width="7" height="7" rx="1.5" fill="#FF4B4B" transform="rotate(-18 111 25)" />
            </svg>
          )}

          {/* Outer Flame Shell (Grey -> Golden Yellow, continuous 60fps keyframe) */}
          <div className="relative w-28 h-32 animate-duo-shell">
            {/* Grey Base Silhouette */}
            <svg viewBox="0 0 120 140" className="w-full h-full animate-duo-grey-fade">
              <path
                d="M64 10C78 24 98 48 98 80C98 110 81 128 60 128C37 128 22 109 22 81C22 61 32 45 38 39C40 48 45 53 51 50C47 36 54 20 64 10Z"
                fill="#4B5963"
              />
              <path
                d="M60 72C68 79 77 90 77 104C77 115 69 123 59 123C49 123 42 115 42 105C42 92 52 80 60 72Z"
                fill="#37464F"
              />
            </svg>

            {/* Golden Outer Shell */}
            <svg viewBox="0 0 120 140" className="w-full h-full absolute inset-0 animate-duo-color-reveal">
              <path
                d="M64 10C78 24 98 48 98 80C98 110 81 128 60 128C37 128 22 109 22 81C22 61 32 45 38 39C40 48 45 53 51 50C47 36 54 20 64 10Z"
                fill="#FFC800"
              />
            </svg>

            {/* Inner Coral-Orange + White Core (Independent higher leap!) */}
            <svg viewBox="0 0 120 140" className="w-full h-full absolute inset-0 animate-duo-core animate-duo-color-reveal">
              <defs>
                <linearGradient id="duoInnerGrad2" x1="60" y1="36" x2="60" y2="122" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FF4B4B" />
                  <stop offset="100%" stopColor="#FF9600" />
                </linearGradient>
              </defs>
              <path
                d="M62 36C74 49 87 65 87 86C87 108 75 122 60 122C43 122 33 108 33 87C33 74 40 63 45 58C46 64 50 68 55 66C52 55 56 44 62 36Z"
                fill="url(#duoInnerGrad2)"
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
            key={isRevealed ? 'lit' : 'dim'}
            className={`text-[72px] leading-none font-black tracking-tight tabular-nums ${
              isRevealed ? 'text-[#FF9600] animate-duo-num-pop' : 'text-[#37464F]'
            }`}
          >
            {isRevealed ? streak : prevStreak}
          </div>

          <div
            className="mt-1.5 text-xl font-extrabold tracking-tight transition-all duration-300"
            style={{
              color: '#FF7B3B',
              opacity: isRevealed ? 1 : 0,
              transform: isRevealed ? 'translateY(0)' : 'translateY(6px)',
            }}
          >
            {pluralDays(streak)}
          </div>
        </div>

        {/* 7-Day Weekly Bar — Exact 32px circles + 32px continuous pill */}
        <div
          className="mt-7 flex flex-col items-center transition-all duration-300"
          style={{
            opacity: isRevealed ? 1 : 0,
            transform: isRevealed ? 'translateY(0)' : 'translateY(12px)',
          }}
        >
          <div style={{ width: `${7 * colW}px` }}>
            {/* Day Labels */}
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

            {/* 32px Row: Grey Circles + Exact 32px Expanding Pill */}
            <div className="relative h-8 grid grid-cols-7 items-center">
              {pillCols > 0 && (
                <div
                  className="absolute top-0 h-8 rounded-full border-2 border-[#FFD900] pointer-events-none"
                  style={{
                    left: `${pillLeft}px`,
                    width: `${pillWidth}px`,
                    background: 'linear-gradient(90deg, #FF7B3B 0%, #FFC800 100%)',
                    transition: 'width 400ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                  }}
                />
              )}

              {WEEK_DAYS.map((label, idx) => {
                const isPastLit = idx < todayIdx && idx >= activeStartIdx;
                const isTodayLit = idx === todayIdx && isExtended;
                const isLit = isPastLit || isTodayLit;

                return (
                  <div key={label} className="relative z-10 flex items-center justify-center">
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
          className="mt-6 text-sm text-neutral-300 leading-relaxed max-w-[260px] transition-all duration-300"
          style={{
            opacity: isRevealed ? 1 : 0,
            transform: isRevealed ? 'translateY(0)' : 'translateY(8px)',
          }}
        >
          {partnerName
            ? `Отличная серия с ${partnerName}! Заходите каждый день, чтобы не потерять огонёк.`
            : 'Отличная серия! Заходите каждый день, чтобы не потерять огонёк.'}
        </p>
      </div>

      {/* Bottom CTA */}
      <div
        className="w-full max-w-sm transition-all duration-300"
        style={{
          opacity: isRevealed ? 1 : 0,
          transform: isRevealed ? 'translateY(0)' : 'translateY(10px)',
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
