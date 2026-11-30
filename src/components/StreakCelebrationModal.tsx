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

type DuoStage = 'dormant' | 'squash' | 'leap' | 'land' | 'extend' | 'settled';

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

    const t1 = window.setTimeout(() => {
      setStage('squash');
      tg.haptic.impact('light');
    }, 320);

    const t2 = window.setTimeout(() => {
      setStage('leap');
      tg.haptic.impact('medium');
    }, 520);

    const t3 = window.setTimeout(() => {
      setStage('land');
      tg.haptic.impact('heavy');
    }, 860);

    const t4 = window.setTimeout(() => {
      setStage('extend');
      tg.haptic.notification('success');
    }, 1360);

    const t5 = window.setTimeout(() => {
      setStage('settled');
    }, 1950);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const prevStreak = Math.max(0, streak - 1);
  const isDormant = stage === 'dormant';
  const isSquash = stage === 'squash';
  const isLeap = stage === 'leap';
  const isRevealed = stage === 'land' || stage === 'extend' || stage === 'settled';
  const isExtended = stage === 'extend' || stage === 'settled';

  const todayIdx = getMoscowDayIndex();
  const activeStartIdx = Math.max(0, todayIdx - (streak - 1));
  const preExtendCount = Math.max(0, todayIdx - activeStartIdx);
  const fullCount = todayIdx - activeStartIdx + 1;
  const pillCount = isExtended ? fullCount : preExtendCount;

  // Flame transform per stage
  let flameTransform = 'translateY(0px) scaleX(1) scaleY(1)';
  let flameTransition = 'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)';
  if (isSquash) {
    flameTransform = 'translateY(24px) scaleX(1.38) scaleY(0.54)';
    flameTransition = 'transform 180ms cubic-bezier(0.4, 0, 0.2, 1)';
  } else if (isLeap) {
    flameTransform = 'translateY(-44px) scaleX(0.88) scaleY(1.16)';
    flameTransition = 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)';
  } else if (isRevealed) {
    flameTransform = 'translateY(0px) scaleX(1) scaleY(1)';
    flameTransition = 'transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1)';
  }

  return createPortal(
    <div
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
        {/* Flame + Shadow + Sparks */}
        <div className="relative w-44 h-44 flex items-center justify-center">
          {/* Speed streaks during leap */}
          {isLeap && (
            <svg viewBox="0 0 160 160" className="absolute inset-0 w-full h-full pointer-events-none">
              <line x1="42" y1="70" x2="42" y2="128" stroke="#FFC800" strokeWidth="3.5" strokeLinecap="round" opacity="0.75" />
              <line x1="118" y1="64" x2="118" y2="122" stroke="#FFC800" strokeWidth="3.5" strokeLinecap="round" opacity="0.75" />
              <line x1="80" y1="95" x2="80" y2="145" stroke="#FF9600" strokeWidth="5" strokeLinecap="round" opacity="0.65" />
            </svg>
          )}

          {/* Sparks & diamond confetti burst on land */}
          {stage === 'land' && (
            <svg viewBox="0 0 180 180" className="absolute inset-0 w-full h-full pointer-events-none animate-duo-spark">
              <line x1="46" y1="54" x2="34" y2="34" stroke="#FFC800" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="90" y1="30" x2="90" y2="10" stroke="#FFC800" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="134" y1="54" x2="146" y2="34" stroke="#FFC800" strokeWidth="3.5" strokeLinecap="round" />
              <rect x="52" y="24" width="7" height="7" rx="1.5" fill="#FF4B4B" transform="rotate(25 55 27)" />
              <rect x="122" y="22" width="7" height="7" rx="1.5" fill="#FF4B4B" transform="rotate(-20 125 25)" />
              <circle cx="30" cy="70" r="3.5" fill="#FFC800" />
              <circle cx="150" cy="68" r="3.5" fill="#FFC800" />
            </svg>
          )}

          {/* Soft dark elliptical floor shadow */}
          <div
            className="absolute bottom-3 w-24 h-5 rounded-full bg-black/55 transition-transform duration-300"
            style={{
              transform: isSquash ? 'scaleX(1.3)' : isLeap ? 'scaleX(0.65)' : 'scaleX(1)',
            }}
          />

          {/* The Flame SVG */}
          <div
            className="relative w-32 h-36"
            style={{
              transform: flameTransform,
              transition: flameTransition,
              transformOrigin: 'center bottom',
            }}
          >
            {isDormant ? (
              /* Dormant Slate-Grey Flat Vector Flame */
              <svg viewBox="0 0 120 140" className="w-full h-full">
                <path
                  d="M65 8C65 8 98 38 98 76C98 106 82 128 60 128C35 128 22 108 22 80C22 61 32 45 36 41C38 49 43 54 49 52C44 37 54 18 65 8Z"
                  fill="#4B5963"
                />
                <path
                  d="M61 72C61 72 78 86 78 103C78 115 70 124 59 124C48 124 41 115 41 104C41 90 61 72 61 72Z"
                  fill="#37464F"
                />
              </svg>
            ) : isSquash ? (
              /* Squash & Anticipation Blob (Golden-Yellow + Coral Core) */
              <svg viewBox="0 0 120 140" className="w-full h-full">
                <rect x="14" y="48" width="92" height="78" rx="39" fill="#FFC800" />
                <path
                  d="M58 68C72 68 82 78 82 92C82 106 70 114 56 114C42 114 34 104 34 92C34 80 44 68 58 68Z"
                  fill="#FF4B4B"
                />
              </svg>
            ) : (
              /* Lit 3-Layer "Stronger" Duolingo Flame */
              <svg viewBox="0 0 120 140" className="w-full h-full">
                <defs>
                  <linearGradient id="duoInnerGrad" x1="60" y1="36" x2="60" y2="124" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FF4B4B" />
                    <stop offset="100%" stopColor="#FF9600" />
                  </linearGradient>
                </defs>
                {/* Outer Golden-Yellow Layer */}
                <path
                  d="M65 8C65 8 100 38 100 76C100 107 83 128 60 128C34 128 20 107 20 79C20 60 31 44 36 39C38 48 43 54 50 51C44 36 54 18 65 8Z"
                  fill="#FFC800"
                />
                {/* Middle Coral-to-Orange Layer */}
                <path
                  d="M63 34C63 34 88 58 88 84C88 106 76 122 60 122C42 122 33 106 33 86C33 73 41 62 45 58C46 64 50 68 55 66C51 55 56 42 63 34Z"
                  fill="url(#duoInnerGrad)"
                />
                {/* Crisp White Core Teardrop */}
                <path
                  d="M60 76C60 76 74 88 74 102C74 112 68 119 59 119C50 119 45 112 45 103C45 91 60 76 60 76Z"
                  fill="#FFFFFF"
                />
              </svg>
            )}
          </div>
        </div>

        {/* Big Rounded Counter + Label */}
        <div className="mt-2 flex flex-col items-center">
          <div
            className="text-[72px] leading-none font-black tracking-tight tabular-nums transition-all duration-300"
            style={{
              color: isRevealed ? '#FF9600' : '#37464F',
              transform: stage === 'land' ? 'scale(1.12)' : 'scale(1)',
              transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            {isRevealed ? streak : prevStreak}
          </div>

          <div
            className="mt-1 text-xl font-extrabold tracking-tight transition-all duration-300"
            style={{
              color: '#FF7B3B',
              opacity: isRevealed ? 1 : 0,
              transform: isRevealed ? 'translateY(0)' : 'translateY(8px)',
            }}
          >
            {pluralDays(streak)}
          </div>
        </div>

        {/* 7-Day Continuous Capsule Pill Tracker */}
        <div
          className="w-full mt-7 p-4 rounded-2xl bg-[#131920] border border-white/8 transition-all duration-400"
          style={{
            opacity: isRevealed ? 1 : 0,
            transform: isRevealed ? 'translateY(0)' : 'translateY(14px)',
          }}
        >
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

          {/* Slots + Continuous Expanding Gradient Capsule */}
          <div className="relative h-10 grid grid-cols-7 items-center">
            {/* Expanding Continuous Capsule Pill */}
            {pillCount > 0 && (
              <div
                className="absolute top-0 bottom-0 rounded-full border-2 border-[#FFD900] pointer-events-none"
                style={{
                  left: `calc(${(activeStartIdx / 7) * 100}% + 2px)`,
                  width: `calc(${(pillCount / 7) * 100}% - 4px)`,
                  background: 'linear-gradient(90deg, #FF8B1A 0%, #FFC800 100%)',
                  transition: 'width 420ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
              />
            )}

            {WEEK_DAYS.map((label, idx) => {
              const isPastLit = idx < todayIdx && idx >= activeStartIdx;
              const isTodayLit = idx === todayIdx && isExtended;
              const isLit = isPastLit || isTodayLit;

              return (
                <div key={label} className="relative z-10 flex items-center justify-center">
                  {/* Golden splash ring on Today when pill extends */}
                  {idx === todayIdx && stage === 'extend' && (
                    <div className="absolute w-9 h-9 rounded-full border-2 border-[#FFC800] animate-duo-splash pointer-events-none" />
                  )}

                  {isLit ? (
                    <svg viewBox="0 0 20 20" className="w-5 h-5" fill="none">
                      <path
                        d="M4.5 10.5L8.2 14.2L15.5 6.5"
                        stroke="#131920"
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

        {/* Subtitle */}
        <p
          className="mt-5 text-sm text-neutral-300 leading-relaxed max-w-[260px] transition-all duration-400"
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
        className="w-full max-w-sm transition-all duration-300"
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
