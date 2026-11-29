import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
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
  const [rolled, setRolled] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setRolled(false);
      return;
    }
    setRolled(false);
    tg.haptic.impact('light');

    const t = window.setTimeout(() => {
      setRolled(true);
      tg.haptic.notification('success');
    }, 180);

    return () => window.clearTimeout(t);
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const prevCount = Math.max(0, streak - 1);
  const todayIdx = getMoscowDayIndex();
  const activeStartIdx = Math.max(0, todayIdx - (streak - 1));

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-black/75 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass w-full max-w-[340px] p-6 shadow-2xl relative flex flex-col items-center text-center gap-5 border border-white/14 animate-streak-card"
      >
        <button
          onClick={onClose}
          className="absolute right-3.5 top-3.5 p-2 rounded-full text-neutral-500 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Custom Vector Flame */}
        <div className="pt-2 flex items-center justify-center">
          <svg
            viewBox="0 0 64 76"
            className="w-16 h-[76px] animate-flame-ignite"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="flameOuter" x1="32" y1="4" x2="32" y2="72" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFB84D" />
                <stop offset="55%" stopColor="#FF7A33" />
                <stop offset="100%" stopColor="#E64A2E" />
              </linearGradient>
              <linearGradient id="flameInner" x1="32" y1="28" x2="32" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFF0B8" />
                <stop offset="100%" stopColor="#FFB040" />
              </linearGradient>
            </defs>
            <path
              d="M34.2 5.2C34.2 5.2 49.5 18.6 52.8 34.4C54.3 41.5 53.2 48.2 49.9 53.9C52.1 50.8 53.2 46.8 53.2 46.8C55.8 53.2 54.4 61.5 48.8 66.8C44.2 71.1 38.2 73 32 73C19.6 73 10.5 63.4 10.5 50.6C10.5 40.3 16.7 31.8 22.1 25.1C26.9 19.1 31.4 12.7 34.2 5.2Z"
              fill="url(#flameOuter)"
            />
            <path
              d="M33.2 31.5C33.2 31.5 42.1 40.4 42.1 51.3C42.1 58.9 37.6 64.5 31.9 64.5C26.2 64.5 21.8 58.9 21.8 51.3C21.8 44.5 27.6 38.8 33.2 31.5Z"
              fill="url(#flameInner)"
            />
          </svg>
        </div>

        {/* Odometer Roll Counter */}
        <div className="flex flex-col items-center">
          <div className="h-[54px] overflow-hidden relative flex items-start justify-center">
            <div
              className="flex flex-col items-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: rolled ? 'translateY(-54px)' : 'translateY(0px)' }}
            >
              <span className="h-[54px] flex items-center text-[46px] font-bold leading-none tracking-tight text-neutral-400 tabular-nums">
                {prevCount}
              </span>
              <span className="h-[54px] flex items-center text-[46px] font-bold leading-none tracking-tight text-white tabular-nums">
                {streak}
              </span>
            </div>
          </div>

          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF9442] mt-1">
            {pluralDays(streak)} подряд
          </div>

          <p className="text-xs text-neutral-400 leading-relaxed mt-2 max-w-[240px]">
            {partnerName
              ? `Вы с ${partnerName} отвечаете каждый день без пропусков.`
              : 'Вы отвечаете каждый день без пропусков.'}
          </p>
        </div>

        {/* Minimalist 7-day Strip */}
        <div className="w-full px-3 py-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] grid grid-cols-7 gap-1">
          {WEEK_DAYS.map((label, idx) => {
            const isLit = idx <= todayIdx && idx >= activeStartIdx;
            const isToday = idx === todayIdx;
            return (
              <div key={label} className="flex flex-col items-center gap-1.5">
                <span className={`text-[10px] font-medium ${isToday ? 'text-white' : 'text-neutral-500'}`}>
                  {label}
                </span>
                <div
                  style={{ transitionDelay: `${140 + idx * 45}ms` }}
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-all duration-300 ${
                    rolled && isLit
                      ? 'bg-[#FF8533] text-black scale-100'
                      : 'bg-white/[0.06] border border-white/10 text-transparent scale-90'
                  }`}
                >
                  <Check className="w-3 h-3" strokeWidth={3} />
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={onClose}
          className="w-full apple-btn-primary py-3 text-xs font-semibold"
        >
          Продолжить
        </button>
      </div>
    </div>,
    document.body
  );
};
