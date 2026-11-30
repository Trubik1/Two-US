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

// 6-segment closed cubic bezier path topology:
// [M_x, M_y,  c1x1, c1y1, c1x2, c1y2, p1x, p1y,  ... x6] -> 2 + 6*6 = 38 numbers
type PathNums = number[];

// 1. Chubby Duolingo Flame (120x140 viewBox)
const FLAME_OUTER: PathNums = [
  64, 12,
  79, 26, 98, 48, 98, 80,
  98, 108, 82, 128, 60, 128,
  36, 128, 22, 108, 22, 80,
  22, 60, 31, 45, 38, 39,
  40, 48, 45, 53, 51, 50,
  47, 36, 54, 21, 64, 12,
];

// 2. Squashed Golden Ember Ball ("Шарик" — wide & low over shadow)
const BALL_OUTER: PathNums = [
  60, 56,
  88, 56, 106, 68, 106, 92,
  106, 114, 88, 128, 60, 128,
  32, 128, 14, 114, 14, 92,
  14, 68, 32, 56, 46, 56,
  50, 56, 54, 56, 57, 56,
  58, 56, 59, 56, 60, 56,
];

// 3. Clean Symmetrical Rising Droplet Rocket ("Капелька" high up, wraps inner core cleanly)
const ROCKET_OUTER: PathNums = [
  60, 2,
  78, 26, 86, 46, 86, 60,
  86, 76, 75, 86, 60, 86,
  45, 86, 34, 76, 34, 60,
  34, 46, 42, 26, 51, 14,
  54, 10, 57, 6, 59, 3,
  59, 3, 60, 2, 60, 2,
];

// Inner Coral-Orange Flame (same 38-number topology)
const FLAME_INNER: PathNums = [
  62, 38,
  74, 50, 86, 66, 86, 87,
  86, 108, 75, 122, 60, 122,
  43, 122, 34, 108, 34, 87,
  34, 74, 40, 64, 45, 59,
  46, 65, 50, 69, 55, 67,
  52, 56, 56, 45, 62, 38,
];

const BALL_INNER: PathNums = [
  60, 74,
  76, 74, 84, 84, 84, 98,
  84, 112, 74, 120, 60, 120,
  46, 120, 36, 112, 36, 98,
  36, 84, 44, 74, 52, 74,
  55, 74, 57, 74, 58, 74,
  59, 74, 60, 74, 60, 74,
];

// Inner Fiery Core inside Rising Droplet ("Капелька")
const ROCKET_INNER: PathNums = [
  60, 14,
  72, 32, 78, 46, 78, 58,
  78, 70, 70, 78, 60, 78,
  50, 78, 42, 70, 42, 58,
  42, 46, 48, 32, 54, 23,
  56, 20, 58, 17, 59, 15,
  59, 15, 60, 14, 60, 14,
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
  const corePathRef = useRef<SVGPathElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const sparksRef = useRef<SVGSVGElement | null>(null);
  const swooshRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    if (!isOpen || streak < 1) return;

    setPhase('morphing');
    let rafId = 0;
    const totalMorphMs = 2650; // 2.65s morph (dormant -> ball -> droplet -> flame) + 1.4s pill extend = ~4.1s
    const startTime = performance.now();
    let firedBallHaptic = false;
    let firedDropHaptic = false;
    let firedLandHaptic = false;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const u = Math.min(1, elapsed / totalMorphMs);

      let outerD = '';
      let innerD = '';
      let outerFill = 'rgb(75, 89, 99)';
      let innerFill = 'rgb(55, 70, 79)';
      let coreOpacity = 0;
      let coreScale = 0.5;
      let coreY = 0;
      let haloOpacity = 0;
      let shadowScale = 1;
      let sparksOpacity = 0;
      let sparksY = 0;
      let swooshOpacity = 0;

      if (u < 0.20) {
        // 0.00 - 0.53s: Dormant grey flame
        outerD = lerpPath(FLAME_OUTER, FLAME_OUTER, 0);
        innerD = lerpPath(FLAME_INNER, FLAME_INNER, 0);
      } else if (u < 0.42) {
        // 0.53 - 1.11s: Smooth morph into glowing golden-orange BALL ("Шарик")
        if (!firedBallHaptic) {
          firedBallHaptic = true;
          tg.haptic.impact('light');
        }
        const t = easeInOutCubic((u - 0.20) / 0.22);
        outerD = lerpPath(FLAME_OUTER, BALL_OUTER, t);
        innerD = lerpPath(FLAME_INNER, BALL_INNER, t);
        outerFill = lerpRgb([75, 89, 99], [255, 200, 0], t);
        innerFill = lerpRgb([55, 70, 79], [255, 75, 75], t);
        haloOpacity = t * 0.45;
        shadowScale = lerp(1, 0.85, t);
      } else if (u < 0.70) {
        // 1.11 - 1.85s: Ball stretches upward into clean DROPLET ROCKET ("Капелька")
        if (!firedDropHaptic) {
          firedDropHaptic = true;
          tg.haptic.impact('medium');
        }
        const t = easeInOutCubic((u - 0.42) / 0.28);
        outerD = lerpPath(BALL_OUTER, ROCKET_OUTER, t);
        innerD = lerpPath(BALL_INNER, ROCKET_INNER, t);
        outerFill = 'rgb(255, 200, 0)';
        innerFill = 'rgb(255, 88, 42)';
        coreOpacity = t * 0.95;
        coreScale = lerp(0.5, 0.72, t);
        coreY = -44 * t;
        haloOpacity = 0.45 + t * 0.2;
        shadowScale = lerp(0.85, 0.48, t);
        swooshOpacity = Math.sin(t * Math.PI) * 0.85;
      } else {
        // 1.85 - 2.65s: Continuous forward bloom from Droplet Rocket -> Full 3-Layer Flame
        if (!firedLandHaptic) {
          firedLandHaptic = true;
          tg.haptic.impact('heavy');
          setPhase('landed');
        }
        const raw = Math.min(1, (u - 0.70) / 0.30);
        const t = Math.max(0, Math.min(1.08, easeOutBack(raw)));
        outerD = lerpPath(ROCKET_OUTER, FLAME_OUTER, t);
        innerD = lerpPath(ROCKET_INNER, FLAME_INNER, t);
        outerFill = 'rgb(255, 200, 0)';
        innerFill = 'url(#duoInnerGradMorph)';
        coreOpacity = 1;
        coreScale = lerp(0.72, 1, Math.min(1, t));
        coreY = lerp(-44, 0, Math.min(1, t));
        haloOpacity = lerp(0.65, 1, raw);
        shadowScale = lerp(0.48, 1, Math.min(1, t));
        sparksOpacity = Math.sin(raw * Math.PI);
        sparksY = -22 * raw;
      }

      if (outerPathRef.current) {
        outerPathRef.current.setAttribute('d', outerD);
        outerPathRef.current.setAttribute('fill', outerFill);
      }
      if (innerPathRef.current) {
        innerPathRef.current.setAttribute('d', innerD);
        innerPathRef.current.setAttribute('fill', innerFill);
      }
      if (corePathRef.current) {
        corePathRef.current.setAttribute('opacity', String(coreOpacity));
        corePathRef.current.setAttribute(
          'transform',
          `translate(60, ${102 + coreY}) scale(${coreScale}) translate(-60, -102)`
        );
      }
      if (swooshRef.current) swooshRef.current.setAttribute('opacity', String(swooshOpacity));
      if (haloRef.current) haloRef.current.style.opacity = String(haloOpacity);
      if (shadowRef.current) shadowRef.current.style.transform = `scaleX(${shadowScale})`;
      if (sparksRef.current) {
        sparksRef.current.style.opacity = String(sparksOpacity);
        sparksRef.current.style.transform = `translateY(${sparksY}px)`;
      }

      if (u < 1) {
        rafId = requestAnimationFrame(tick);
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
        {/* Continuous 60fps SVG Morphing Flame */}
        <div className="relative w-44 h-48 flex items-center justify-center">
          <div
            ref={haloRef}
            className="absolute w-36 h-36 rounded-full pointer-events-none"
            style={{
              background: 'radial-gradient(circle, rgba(255,150,0,0.32) 0%, rgba(255,75,75,0.08) 48%, transparent 72%)',
              opacity: 0,
            }}
          />

          <div
            ref={shadowRef}
            className="absolute bottom-3 w-20 h-4 rounded-full bg-black/55"
          />

          {/* Curved Flame Sparks */}
          <svg
            ref={sparksRef}
            viewBox="0 0 160 160"
            className="absolute -top-4 w-40 h-40 pointer-events-none"
            style={{ opacity: 0 }}
          >
            <circle cx="38" cy="52" r="3.5" fill="#FFC800" />
            <circle cx="80" cy="24" r="4" fill="#FFC800" />
            <circle cx="122" cy="50" r="3.5" fill="#FFC800" />
            <rect x="52" y="30" width="7" height="7" rx="2" fill="#FF4B4B" transform="rotate(24 55 33)" />
            <rect x="102" y="28" width="7" height="7" rx="2" fill="#FF4B4B" transform="rotate(-18 105 31)" />
          </svg>

          <svg viewBox="0 0 120 140" className={`w-32 h-36 overflow-visible ${isLanded ? 'animate-duo-lick' : ''}`}>
            <defs>
              <linearGradient id="duoInnerGradMorph" x1="60" y1="36" x2="60" y2="122" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FF4B4B" />
                <stop offset="100%" stopColor="#FF9600" />
              </linearGradient>
            </defs>
            <path
              ref={swooshRef}
              d="M72 68C84 86 78 112 58 124C66 106 67 88 59 72Z"
              fill="#FFC800"
              opacity="0"
            />
            <path ref={outerPathRef} fill="rgb(75, 89, 99)" />
            <path ref={innerPathRef} fill="rgb(55, 70, 79)" />
            <path
              ref={corePathRef}
              d="M60 77C66 83 73 92 73 103C73 113 67 119 59 119C51 119 46 113 46 104C46 93 54 83 60 77Z"
              fill="#FFFFFF"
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
