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

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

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
  const [phase, setPhase] = useState<'morphing' | 'revealed' | 'extended'>('morphing');
  const flameContainerRef = useRef<HTMLDivElement | null>(null);
  const heartContainerRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const flameAnimRef = useRef<AnimationItem | null>(null);
  const heartAnimRef = useRef<AnimationItem | null>(null);

  useEffect(() => {
    if (!isOpen || streak < 1) return;

    setPhase('morphing');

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

    let rafId = 0;
    const totalMorphMs = 2350;
    const startTime = performance.now();
    let startedFlame = false;
    let startedHeart = false;
    let triggeredReveal = false;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const u = Math.min(1, elapsed / totalMorphMs);

      const flameEl = flameContainerRef.current;
      const heartEl = heartContainerRef.current;
      const haloEl = haloRef.current;

      if (u < 0.24) {
        // 0.00 - 0.56s: Calm dormant greyscale flame
        if (flameEl) {
          flameEl.style.filter = 'grayscale(1) brightness(0.5)';
          flameEl.style.opacity = '1';
          flameEl.style.transform = 'scale(0.9)';
        }
        if (heartEl) {
          heartEl.style.opacity = '0';
          heartEl.style.clipPath = 'circle(0% at 50% 56%)';
          heartEl.style.transform = 'scale(0.45)';
        }
        if (haloEl) haloEl.style.opacity = '0';
      } else if (u < 0.54) {
        // 0.56 - 1.27s: Smooth color ignition of 🔥
        if (!startedFlame) {
          startedFlame = true;
          tg.haptic.impact('medium');
          flameAnimRef.current?.setSpeed(1.25);
          flameAnimRef.current?.goToAndPlay(0, true);
        }
        const t = easeInOutCubic((u - 0.24) / 0.30);
        if (flameEl) {
          flameEl.style.filter = `grayscale(${(1 - t).toFixed(3)}) brightness(${(0.5 + 0.5 * t).toFixed(3)})`;
          flameEl.style.opacity = '1';
          flameEl.style.transform = `scale(${(0.9 + 0.16 * t).toFixed(3)})`;
        }
        if (heartEl) {
          heartEl.style.opacity = '0';
          heartEl.style.clipPath = 'circle(0% at 50% 56%)';
          heartEl.style.transform = 'scale(0.45)';
        }
        if (haloEl) {
          haloEl.style.opacity = (t * 0.75).toFixed(3);
          haloEl.style.background =
            'radial-gradient(circle, rgba(255,150,0,0.30) 0%, rgba(255,75,75,0.09) 48%, transparent 72%)';
        }
      } else {
        // 1.27 - 2.35s: ❤️‍🔥 emerges smoothly from INSIDE the burning flame core (clip-path iris + scale)
        if (!startedHeart) {
          startedHeart = true;
          tg.haptic.impact('heavy');
          heartAnimRef.current?.goToAndPlay(0, true);
        }
        const raw = (u - 0.54) / 0.46;
        const t = easeOutCubic(raw);
        const radiusPct = (t * 78).toFixed(2);
        const heartScale = (0.45 + 0.55 * t).toFixed(3);
        // Flame stays visible until heart covers 55%, then smoothly melts away
        const flameFade = raw < 0.45 ? 1 : Math.max(0, 1 - (raw - 0.45) / 0.55);
        const flameScale = (1.06 + 0.14 * t).toFixed(3);

        if (flameEl) {
          flameEl.style.filter = 'grayscale(0) brightness(1)';
          flameEl.style.opacity = flameFade.toFixed(3);
          flameEl.style.transform = `scale(${flameScale})`;
        }
        if (heartEl) {
          heartEl.style.opacity = Math.min(1, raw * 2.4).toFixed(3);
          heartEl.style.clipPath = `circle(${radiusPct}% at 50% 56%)`;
          heartEl.style.transform = `scale(${heartScale})`;
        }
        if (haloEl) {
          haloEl.style.opacity = (0.75 + 0.25 * t).toFixed(3);
          haloEl.style.background =
            'radial-gradient(circle, rgba(255,68,92,0.30) 0%, rgba(255,150,0,0.14) 48%, transparent 72%)';
        }

        if (raw >= 0.85 && !triggeredReveal) {
          triggeredReveal = true;
          setPhase('revealed');
        }
      }

      if (u < 1) {
        rafId = requestAnimationFrame(tick);
      } else if (!triggeredReveal) {
        triggeredReveal = true;
        setPhase('revealed');
      }
    };

    rafId = requestAnimationFrame(tick);

    const tExtend = window.setTimeout(() => {
      setPhase('extended');
      tg.haptic.notification('success');
    }, 2850);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(tExtend);
      flameAnimRef.current?.destroy();
      heartAnimRef.current?.destroy();
      flameAnimRef.current = null;
      heartAnimRef.current = null;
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
        {/* Continuous 60FPS Inside-Out Morph: Grey 🔥 -> Lit 🔥 -> ❤️‍🔥 Heart on Fire */}
        <div className="relative w-44 h-44 flex items-center justify-center">
          <div
            ref={haloRef}
            className="absolute w-36 h-36 rounded-full pointer-events-none"
            style={{ opacity: 0 }}
          />

          <div
            ref={flameContainerRef}
            className="absolute w-36 h-36"
            style={{
              filter: 'grayscale(1) brightness(0.5)',
              transform: 'scale(0.9)',
            }}
          />

          <div
            ref={heartContainerRef}
            className="absolute w-40 h-40"
            style={{
              opacity: 0,
              clipPath: 'circle(0% at 50% 56%)',
              transform: 'scale(0.45)',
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

        {/* 7-Day Weekly Bar — Exact 32px circles + 32px continuous pill */}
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
