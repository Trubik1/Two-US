import React, { useEffect, useRef, useState } from 'react';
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

// 6-segment closed cubic bezier path topology (38 numbers: M + 6x C)
type PathNums = number[];

// Panel 1: Matte Rounded Flame (120x140 viewBox)
const FLAME_OUTER: PathNums = [
  64, 14,
  80, 28, 98, 48, 98, 80,
  98, 108, 82, 128, 60, 128,
  36, 128, 22, 108, 22, 80,
  22, 60, 31, 45, 38, 39,
  40, 48, 45, 53, 51, 50,
  47, 36, 54, 22, 64, 14,
];

const FLAME_INNER: PathNums = [
  60, 68,
  70, 76, 78, 88, 78, 102,
  78, 114, 70, 122, 60, 122,
  50, 122, 42, 114, 42, 102,
  42, 88, 50, 76, 60, 68,
  60, 68, 60, 68, 60, 68,
  60, 68, 60, 68, 60, 68,
];

// Panel 2: Golden-Orange Ball with Coral Center ("Шарик")
const BALL_OUTER: PathNums = [
  60, 52,
  86, 52, 104, 66, 104, 90,
  104, 114, 86, 128, 60, 128,
  34, 128, 16, 114, 16, 90,
  16, 66, 34, 52, 48, 52,
  52, 52, 56, 52, 58, 52,
  59, 52, 60, 52, 60, 52,
];

const BALL_INNER: PathNums = [
  60, 70,
  74, 70, 82, 79, 82, 92,
  82, 105, 74, 114, 60, 114,
  46, 114, 38, 105, 38, 92,
  38, 79, 46, 70, 60, 70,
  60, 70, 60, 70, 60, 70,
  60, 70, 60, 70, 60, 70,
];

// Panel 3: Rising Fiery Droplet ("Капелька" high up)
const ROCKET_OUTER: PathNums = [
  60, 2,
  77, 24, 84, 42, 84, 56,
  84, 72, 74, 82, 60, 82,
  46, 82, 36, 72, 36, 56,
  36, 42, 43, 24, 52, 13,
  55, 9, 57, 5, 59, 3,
  59, 3, 60, 2, 60, 2,
];

const ROCKET_INNER: PathNums = [
  60, 14,
  71, 30, 76, 44, 76, 55,
  76, 67, 69, 75, 60, 75,
  51, 75, 44, 67, 44, 55,
  44, 44, 49, 30, 60, 14,
  60, 14, 60, 14, 60, 14,
  60, 14, 60, 14, 60, 14,
];

// Panel 4: Burning Heart ❤️‍🔥 (Outer Golden Flame Shell + Crisp Red Heart Inner)
const HEART_FLAME_OUTER: PathNums = [
  60, 8,
  76, 20, 106, 42, 106, 74,
  106, 104, 82, 122, 60, 132,
  38, 122, 14, 104, 14, 74,
  14, 42, 38, 22, 46, 18,
  49, 28, 54, 24, 60, 8,
  60, 8, 60, 8, 60, 8,
];

const HEART_INNER: PathNums = [
  60, 56,
  68, 42, 92, 44, 92, 68,
  92, 88, 76, 104, 60, 118,
  44, 104, 28, 88, 28, 68,
  28, 44, 52, 42, 60, 56,
  60, 56, 60, 56, 60, 56,
  60, 56, 60, 56, 60, 56,
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function lerpPath(p1: PathNums, p2: PathNums, t: number): string {
  const n = new Array<number>(p1.length);
  for (let i = 0; i < p1.length; i++) {
    n[i] = Math.round((p1[i] + (p2[i] - p1[i]) * t) * 10) / 10;
  }
  return `M${n[0]} ${n[1]} C${n[2]} ${n[3]} ${n[4]} ${n[5]} ${n[6]} ${n[7]} C${n[8]} ${n[9]} ${n[10]} ${n[11]} ${n[12]} ${n[13]} C${n[14]} ${n[15]} ${n[16]} ${n[17]} ${n[18]} ${n[19]} C${n[20]} ${n[21]} ${n[22]} ${n[23]} ${n[24]} ${n[25]} C${n[26]} ${n[27]} ${n[28]} ${n[29]} ${n[30]} ${n[31]} C${n[32]} ${n[33]} ${n[34]} ${n[35]} ${n[36]} ${n[37]} Z`;
}

function lerpRgb(c1: [number, number, number], c2: [number, number, number], t: number): string {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r}, ${g}, ${b})`;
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
  const [phase, setPhase] = useState<'morphing' | 'landed' | 'extended'>('morphing');
  const outerPathRef = useRef<SVGPathElement | null>(null);
  const innerPathRef = useRef<SVGPathElement | null>(null);
  const dropCoreRef = useRef<SVGPathElement | null>(null);
  const heartGlossRef = useRef<SVGPathElement | null>(null);
  const swooshRef = useRef<SVGPathElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen || streak < 1) return;

    setPhase('morphing');
    let rafId = 0;
    const totalMorphMs = 2850;
    const startTime = performance.now();
    let firedBall = false;
    let firedDrop = false;
    let firedLand = false;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const u = Math.min(1, elapsed / totalMorphMs);

      let outerD = '';
      let innerD = '';
      let outerFill = 'rgb(75, 89, 99)';
      let innerFill = 'rgb(55, 70, 79)';
      let dropCoreOpacity = 0;
      let heartGlossOpacity = 0;
      let swooshOpacity = 0;
      let haloOpacity = 0;
      let haloBg = 'radial-gradient(circle, rgba(255,150,0,0.28) 0%, rgba(255,75,75,0.08) 48%, transparent 72%)';
      let shadowScale = 1;

      if (u < 0.20) {
        // Panel 1: Dormant Matte Slate-Grey Flame (0 - 0.57s)
        outerD = lerpPath(FLAME_OUTER, FLAME_OUTER, 0);
        innerD = lerpPath(FLAME_INNER, FLAME_INNER, 0);
      } else if (u < 0.42) {
        // Panel 2: Smooth morph into Glowing Golden-Orange Ball ("Шарик", 0.57 - 1.20s)
        if (!firedBall) {
          firedBall = true;
          tg.haptic.impact('light');
        }
        const t = easeInOutCubic((u - 0.20) / 0.22);
        outerD = lerpPath(FLAME_OUTER, BALL_OUTER, t);
        innerD = lerpPath(FLAME_INNER, BALL_INNER, t);
        outerFill = lerpRgb([75, 89, 99], [255, 194, 24], t);
        innerFill = lerpRgb([55, 70, 79], [255, 92, 54], t);
        haloOpacity = t * 0.45;
        shadowScale = lerp(1, 0.85, t);
      } else if (u < 0.70) {
        // Panel 3: Rising Fiery Droplet + Curved Golden Swoosh ("Капелька", 1.20 - 2.00s)
        if (!firedDrop) {
          firedDrop = true;
          tg.haptic.impact('medium');
        }
        const t = easeInOutCubic((u - 0.42) / 0.28);
        outerD = lerpPath(BALL_OUTER, ROCKET_OUTER, t);
        innerD = lerpPath(BALL_INNER, ROCKET_INNER, t);
        outerFill = 'rgb(255, 168, 28)';
        innerFill = 'rgb(255, 88, 42)';
        dropCoreOpacity = t;
        swooshOpacity = Math.sin(t * Math.PI) * 0.95;
        haloOpacity = 0.45 + t * 0.2;
        shadowScale = lerp(0.85, 0.45, t);
      } else {
        // Panel 4: Blooms continuously into ❤️‍🔥 Burning Heart (2.00 - 2.85s)
        if (!firedLand) {
          firedLand = true;
          tg.haptic.impact('heavy');
          setPhase('landed');
        }
        const raw = Math.min(1, (u - 0.70) / 0.30);
        const t = Math.max(0, Math.min(1.06, easeOutBack(raw)));
        outerD = lerpPath(ROCKET_OUTER, HEART_FLAME_OUTER, t);
        innerD = lerpPath(ROCKET_INNER, HEART_INNER, t);
        outerFill = 'url(#storyFlameGrad)';
        innerFill = lerpRgb([255, 88, 42], [255, 52, 72], Math.min(1, raw * 1.4));
        dropCoreOpacity = Math.max(0, 1 - raw * 3);
        heartGlossOpacity = Math.max(0, (raw - 0.35) / 0.65);
        haloOpacity = lerp(0.65, 1, raw);
        haloBg = 'radial-gradient(circle, rgba(255,56,78,0.28) 0%, rgba(255,168,28,0.14) 48%, transparent 72%)';
        shadowScale = lerp(0.45, 1, Math.min(1, t));
      }

      if (outerPathRef.current) {
        outerPathRef.current.setAttribute('d', outerD);
        outerPathRef.current.setAttribute('fill', outerFill);
      }
      if (innerPathRef.current) {
        innerPathRef.current.setAttribute('d', innerD);
        innerPathRef.current.setAttribute('fill', innerFill);
      }
      if (dropCoreRef.current) dropCoreRef.current.setAttribute('opacity', String(dropCoreOpacity));
      if (heartGlossRef.current) heartGlossRef.current.setAttribute('opacity', String(heartGlossOpacity));
      if (swooshRef.current) swooshRef.current.setAttribute('opacity', String(swooshOpacity));
      if (haloRef.current) {
        haloRef.current.style.opacity = String(haloOpacity);
        haloRef.current.style.background = haloBg;
      }
      if (shadowRef.current) shadowRef.current.style.transform = `scaleX(${shadowScale})`;

      if (u < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    const tExtend = window.setTimeout(() => {
      setPhase('extended');
      tg.haptic.notification('success');
    }, 3100);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(tExtend);
    };
  }, [isOpen, streak]);

  if (!isOpen || streak < 1) return null;

  const prevStreak = Math.max(0, streak - 1);
  const isLanded = phase === 'landed' || phase === 'extended';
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
        {/* Continuous 60fps 4-Stage Morph: Grey Flame -> Golden Ball -> Droplet + Swoosh -> ❤️‍🔥 */}
        <div className="relative w-44 h-48 flex items-center justify-center">
          <div
            ref={haloRef}
            className="absolute w-36 h-36 rounded-full pointer-events-none"
            style={{ opacity: 0 }}
          />

          <div
            ref={shadowRef}
            className="absolute bottom-3 w-20 h-4 rounded-full bg-black/55"
          />

          <svg viewBox="0 0 120 140" className={`w-36 h-40 overflow-visible ${isLanded ? 'animate-duo-lick' : ''}`}>
            <defs>
              <linearGradient id="storyFlameGrad" x1="60" y1="8" x2="60" y2="132" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFC800" />
                <stop offset="60%" stopColor="#FF9600" />
                <stop offset="100%" stopColor="#FF7B1A" />
              </linearGradient>
              <linearGradient id="storySwooshGrad" x1="60" y1="70" x2="54" y2="138" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFC800" />
                <stop offset="100%" stopColor="#FF7B1A" />
              </linearGradient>
            </defs>

            {/* Curved Golden Flame Swoosh Tail (Panel 3) */}
            <path
              ref={swooshRef}
              d="M58 68 C74 84 78 112 52 138 C64 114 66 94 52 76 C45 84 44 96 42 104 C38 90 44 74 58 68 Z"
              fill="url(#storySwooshGrad)"
              opacity="0"
            />

            {/* Main Outer Shell (Grey Flame -> Golden Ball -> Rising Droplet -> ❤️‍🔥 Outer Flames) */}
            <path ref={outerPathRef} fill="rgb(75, 89, 99)" />

            {/* Main Inner Shape (Inner Flame -> Coral Core -> Droplet Core -> Red Heart) */}
            <path ref={innerPathRef} fill="rgb(55, 70, 79)" />

            {/* White-hot Droplet Core (Panel 3) */}
            <path
              ref={dropCoreRef}
              d="M60 32 C66 42 69 50 69 57 C69 64 65 69 60 69 C55 69 51 64 51 57 C51 50 54 42 60 32 Z"
              fill="#FFFDF5"
              opacity="0"
            />

            {/* Glossy Highlight on Heart (Panel 4) */}
            <path
              ref={heartGlossRef}
              d="M36 66 C36 56 44 52 50 54 C44 58 41 64 41 72 C41 75 36 74 36 66 Z"
              fill="rgba(255,255,255,0.45)"
              opacity="0"
            />
          </svg>
        </div>

        {/* Big Counter */}
        <div className="mt-1 flex flex-col items-center">
          <div
            key={isLanded ? 'lit' : 'dim'}
            className={`text-[72px] leading-none font-black tracking-tight tabular-nums ${
              isLanded ? 'text-[#FF9600] animate-duo-num-pop' : 'text-[#37464F]'
            }`}
          >
            {isLanded ? streak : prevStreak}
          </div>

          <div
            className="mt-1.5 text-xl font-extrabold tracking-tight transition-all duration-400"
            style={{
              color: '#FF7B3B',
              opacity: isLanded ? 1 : 0,
              transform: isLanded ? 'translateY(0)' : 'translateY(8px)',
            }}
          >
            {pluralDays(streak)}
          </div>
        </div>

        {/* 7-Day Weekly Bar — Exact 32px circles + 32px continuous pill */}
        <div
          className="mt-7 flex flex-col items-center transition-all duration-400"
          style={{
            opacity: isLanded ? 1 : 0,
            transform: isLanded ? 'translateY(0)' : 'translateY(14px)',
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
            opacity: isLanded ? 1 : 0,
            transform: isLanded ? 'translateY(0)' : 'translateY(10px)',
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
          opacity: isLanded ? 1 : 0,
          transform: isLanded ? 'translateY(0)' : 'translateY(12px)',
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
