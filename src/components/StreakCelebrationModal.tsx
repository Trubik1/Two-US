import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Flame, Check, X } from 'lucide-react';
import { tg } from '../utils/telegram.js';
import { fireRevealConfetti } from '../utils/confetti.js';

interface StreakCelebrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  streak: number;
  partnerName?: string;
}

const WEEK_DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function getMoscowDayIndex(): number {
  const msk = new Date(Date.now() + 3 * 3600 * 1000);
  // getUTCDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> convert to 0 = Mon ... 6 = Sun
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
  const [displayCount, setDisplayCount] = useState(Math.max(0, streak - 1));

  useEffect(() => {
    if (!isOpen) return;
    tg.haptic.notification('success');
    fireRevealConfetti();
    setDisplayCount(Math.max(0, streak - 1));

    const timer = window.setTimeout(() => {
      setDisplayCount(streak);
      tg.haptic.impact('medium');
    }, 280);

    return () => window.clearTimeout(timer);
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const todayIdx = getMoscowDayIndex();
  const activeStartIdx = Math.max(0, todayIdx - (streak - 1));

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass w-full max-w-sm p-6 sm:p-7 shadow-2xl relative flex flex-col items-center text-center gap-5 border border-amber-300/20"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Animated Flame Halo */}
        <div className="relative mt-2 flex items-center justify-center">
          <div className="absolute w-28 h-28 rounded-full bg-amber-500/15 blur-2xl pointer-events-none" />
          <div className="w-24 h-24 rounded-full bg-gradient-to-b from-amber-400/20 to-orange-500/10 border border-amber-300/35 flex items-center justify-center shadow-lg">
            <Flame className="w-12 h-12 text-amber-300 fill-amber-400/40 animate-flame" strokeWidth={1.75} />
          </div>
        </div>

        {/* Counter Pop-in */}
        <div className="flex flex-col items-center gap-1">
          <div
            key={displayCount}
            className="text-5xl font-extrabold tracking-tight text-white tabular-nums animate-popIn"
          >
            {displayCount}
          </div>
          <div className="text-sm font-semibold uppercase tracking-widest text-amber-300">
            {pluralDays(displayCount)} подряд!
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed mt-1 max-w-[260px]">
            {partnerName
              ? `Вы с ${partnerName} отвечаете каждый день без пропусков. Так держать!`
              : 'Вы отвечаете каждый день без пропусков. Так держать!'}
          </p>
        </div>

        {/* Duolingo-style 7-day Week Strip */}
        <div className="w-full p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 grid grid-cols-7 gap-1.5">
          {WEEK_DAYS.map((label, idx) => {
            const isLit = idx <= todayIdx && idx >= activeStartIdx;
            const isToday = idx === todayIdx;
            return (
              <div key={label} className="flex flex-col items-center gap-1.5">
                <span className={`text-[10px] font-semibold ${isToday ? 'text-amber-300' : 'text-neutral-500'}`}>
                  {label}
                </span>
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-all duration-300 ${
                    isLit
                      ? 'bg-amber-400 text-black shadow-[0_0_12px_rgba(251,191,36,0.45)] scale-105'
                      : 'bg-white/[0.06] border border-white/10 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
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
