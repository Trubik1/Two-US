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

type AnimStage = 'dormant' | 'igniting' | 'counted' | 'weeklit';

function getMoscowDayIndex(): number {
  const msk = new Date(Date.now() + 3 * 3600 * 1000);
  return (msk.getUTCDay() + 6) % 7;
}

function pluralDays(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня';
  return 'дней';
}

export const StreakCelebrationModal: React.FC<StreakCelebrationModalProps> = ({
  isOpen,
  onClose,
  streak,
  partnerName,
}) => {
  const [stage, setStage] = useState<AnimStage>('dormant');

  useEffect(() => {
    if (!isOpen || streak < 1) return;

    setStage('dormant');
    tg.haptic.impact('light');

    const t1 = window.setTimeout(() => {
      setStage('igniting');
    }, 280);

    const t2 = window.setTimeout(() => {
      setStage('counted');
      tg.haptic.impact('medium');
    }, 980);

    const t3 = window.setTimeout(() => {
      setStage('weeklit');
      tg.haptic.notification('success');
    }, 1320);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const prevStreak = Math.max(0, streak - 1);
  const isIgnited = stage !== 'dormant';
  const isCounted = stage === 'counted' || stage === 'weeklit';
  const isWeekLit = stage === 'weeklit';

  const todayIdx = getMoscowDayIndex();
  const activeStartIdx = Math.max(0, todayIdx - (streak - 1));
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/82 backdrop-blur-xl animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass w-full max-w-sm p-6 sm:p-7 shadow-2xl relative flex flex-col items-center text-center gap-5 border border-white/14"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Phased Flame Emblem (Grey -> Bottom-to-Top Color Ignition + Progress Ring) */}
        <div className="relative mt-2 w-28 h-28 flex items-center justify-center">
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 104 104">
            <circle
              cx="52"
              cy="52"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="3"
            />
            <circle
              cx="52"
              cy="52"
              r={ringRadius}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={isIgnited ? 0 : ringCircumference}
              style={{
                transition: 'stroke-dashoffset 720ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </svg>

          <div
            className="relative w-14 h-16 transition-transform duration-500"
            style={{
              transform: stage === 'igniting' ? 'scale(1.07)' : 'scale(1)',
              transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            {/* Dormant Monochrome Grey Flame */}
            <svg viewBox="0 0 64 76" className="w-full h-full">
              <path
                d="M34.5 4C34.5 4 49 18.5 49 36C49 41.2 47.4 45.9 44.7 49.7C46.3 46.8 47 43.3 46.3 39.6C45.3 34.4 41.2 30.8 41.2 30.8C41.2 30.8 41.6 38.2 36.8 42.1C33.4 44.9 29.8 43.2 29.8 43.2C29.8 43.2 31.8 36.4 27.6 31.5C24.9 28.4 20.5 27.2 20.5 27.2C20.5 27.2 15 34.8 15 44C15 58.9 23.2 70 34 70C47.8 70 56 59.3 56 44.5C56 24.4 34.5 4 34.5 4Z"
                fill="#3F3F46"
              />
              <path
                d="M32.5 41C32.5 41 39.5 47.2 39.5 55.2C39.5 61.6 35.8 66 31.5 66C27.2 66 24 61.8 24 55.8C24 49.5 32.5 41 32.5 41Z"
                fill="#52525B"
              />
            </svg>

            {/* Igniting Color Flame (sweeps bottom-to-top via clip-path) */}
            <svg
              viewBox="0 0 64 76"
              className="w-full h-full absolute inset-0"
              style={{
                clipPath: isIgnited ? 'inset(0% 0 0 0)' : 'inset(100% 0 0 0)',
                transition: 'clip-path 700ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <defs>
                <linearGradient id="streakFlameGrad" x1="32" y1="70" x2="32" y2="4" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#EA580C" />
                  <stop offset="55%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#FBBF24" />
                </linearGradient>
              </defs>
              <path
                d="M34.5 4C34.5 4 49 18.5 49 36C49 41.2 47.4 45.9 44.7 49.7C46.3 46.8 47 43.3 46.3 39.6C45.3 34.4 41.2 30.8 41.2 30.8C41.2 30.8 41.6 38.2 36.8 42.1C33.4 44.9 29.8 43.2 29.8 43.2C29.8 43.2 31.8 36.4 27.6 31.5C24.9 28.4 20.5 27.2 20.5 27.2C20.5 27.2 15 34.8 15 44C15 58.9 23.2 70 34 70C47.8 70 56 59.3 56 44.5C56 24.4 34.5 4 34.5 4Z"
                fill="url(#streakFlameGrad)"
              />
              <path
                d="M32.5 41C32.5 41 39.5 47.2 39.5 55.2C39.5 61.6 35.8 66 31.5 66C27.2 66 24 61.8 24 55.8C24 49.5 32.5 41 32.5 41Z"
                fill="#FEF08A"
              />
            </svg>
          </div>
        </div>

        {/* Odometer Counter Roll (prev -> new) */}
        <div className="flex flex-col items-center gap-1">
          <div className="relative h-14 w-28 overflow-hidden flex items-center justify-center">
            <span
              className="absolute text-5xl font-extrabold tracking-tight tabular-nums text-neutral-500 transition-all duration-400"
              style={{
                transform: isCounted ? 'translateY(-110%)' : 'translateY(0%)',
                opacity: isCounted ? 0 : 1,
                transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            >
              {prevStreak}
            </span>
            <span
              className="absolute text-5xl font-extrabold tracking-tight tabular-nums text-white transition-all duration-400"
              style={{
                transform: isCounted ? 'translateY(0%)' : 'translateY(110%)',
                opacity: isCounted ? 1 : 0,
                transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            >
              {streak}
            </span>
          </div>

          <div
            className={`text-xs font-bold uppercase tracking-[0.16em] transition-colors duration-500 ${
              isCounted ? 'text-amber-300' : 'text-neutral-500'
            }`}
          >
            {pluralDays(streak)} подряд
          </div>

          <p
            className="text-xs text-neutral-300 leading-relaxed mt-1 max-w-[260px] transition-all duration-400"
            style={{
              opacity: isCounted ? 1 : 0.45,
            }}
          >
            {partnerName
              ? `Вы с ${partnerName} отвечаете каждый день без пропусков.`
              : 'Вы отвечаете каждый день без пропусков.'}
          </p>
        </div>

        {/* Sequential 7-Day Week Bar */}
        <div className="w-full p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 grid grid-cols-7 gap-1.5">
          {WEEK_DAYS.map((label, idx) => {
            const isPastStreakDay = idx < todayIdx && idx >= activeStartIdx;
            const isToday = idx === todayIdx;
            const isLit = isPastStreakDay || (isToday && isWeekLit);

            return (
              <div key={label} className="flex flex-col items-center gap-1.5">
                <span
                  className={`text-[10px] font-semibold transition-colors duration-300 ${
                    isToday && isWeekLit
                      ? 'text-amber-300'
                      : isToday
                        ? 'text-neutral-300'
                        : 'text-neutral-500'
                  }`}
                >
                  {label}
                </span>
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center transition-all duration-400"
                  style={{
                    backgroundColor: isLit ? '#F59E0B' : 'rgba(255,255,255,0.06)',
                    border: isLit ? '1px solid #FBBF24' : '1px solid rgba(255,255,255,0.1)',
                    transform: isToday && isWeekLit ? 'scale(1.08)' : 'scale(1)',
                    transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
                  }}
                >
                  <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none">
                    <path
                      d="M3.5 8.5L6.5 11.5L12.5 5"
                      stroke={isLit ? '#09090B' : 'transparent'}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="16"
                      strokeDashoffset={isLit ? 0 : 16}
                      style={{
                        transition: 'stroke-dashoffset 320ms ease-out, stroke 200ms ease',
                      }}
                    />
                  </svg>
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={onClose}
          className="w-full apple-btn-primary py-3 text-sm font-semibold"
        >
          Продолжить
        </button>
      </div>
    </div>,
    document.body
  );
};
