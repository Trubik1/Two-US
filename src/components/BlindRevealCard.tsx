import React, { useEffect, useRef, useState } from 'react';
import { Lock, Check, Bell, Clock } from 'lucide-react';
import lottie from 'lottie-web';
import { User } from '../types.js';
import { tg } from '../utils/telegram.js';
import { Avatar } from './Avatar.js';
import { ReactionEffectCanvas } from './ReactionEffectCanvas.js';
import laughStickerData from '../assets/lottie/emoji_laugh.json';

const LaughStickerBurst: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const anim = lottie.loadAnimation({
      container: ref.current,
      renderer: 'svg',
      loop: false,
      autoplay: true,
      animationData: laughStickerData,
    });
    return () => anim.destroy();
  }, []);
  return (
    <div
      ref={ref}
      style={{ left: '50%', top: '48%', transform: 'translate(-50%, -50%)' }}
      className="absolute w-20 h-20 drop-shadow-[0_0_20px_rgba(250,204,21,0.5)] animate-fadeIn"
      aria-hidden="true"
    />
  );
};

interface BlindRevealCardProps {
  partner: User | null;
  partnerAnswered: boolean;
  partnerAnswer: string | null;
  isRevealed: boolean;
  myAnswer: string | null;
  partnerReaction?: string | null;
  onReact?: (reaction: string) => Promise<void> | void;
  onNudgePartner?: () => void;
}

const REACTIONS = ['❤️', '😂', '🥺', '🔥'];

export const BlindRevealCard: React.FC<BlindRevealCardProps> = ({
  partner,
  partnerAnswered,
  partnerAnswer,
  isRevealed,
  myAnswer,
  partnerReaction,
  onReact,
  onNudgePartner,
}) => {
  const [nudged, setNudged] = useState(false);
  const [localReaction, setLocalReaction] = useState<string | null>(partnerReaction || null);
  const [burstKey, setBurstKey] = useState(0);
  const [showBurst, setShowBurst] = useState(false);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    setLocalReaction(partnerReaction || null);
  }, [partnerReaction, partnerAnswer]);

  React.useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  const handleReactClick = async (emoji: string) => {
    tg.haptic.impact(emoji === '🔥' ? 'heavy' : 'light');
    const isSameReaction = localReaction === emoji;
    setLocalReaction(emoji);
    setBurstKey((k) => k + 1);
    setShowBurst(true);
    if (burstTimerRef.current) {
      clearTimeout(burstTimerRef.current);
    }
    const hideDelay = emoji === '🔥' ? 2350 : emoji === '😂' ? 2300 : 1500;
    burstTimerRef.current = setTimeout(() => {
      setShowBurst(false);
      burstTimerRef.current = null;
    }, hideDelay);
    if (onReact && !isSameReaction) {
      await onReact(emoji);
    }
  };

  const handleNudge = () => {
    tg.haptic.impact('medium');
    setNudged(true);
    if (onNudgePartner) {
      onNudgePartner();
    }
    setTimeout(() => setNudged(false), 4000);
  };

  const partnerName = partner ? partner.first_name : 'Партнер';

  // 1. Both answered -> Full Reveal
  if (isRevealed && partnerAnswer) {
    const isExactMatch = Boolean(
      myAnswer &&
        partnerAnswer &&
        !myAnswer.startsWith('🔒 [') &&
        myAnswer.trim().length > 0 &&
        myAnswer.trim().toLowerCase() === partnerAnswer.trim().toLowerCase()
    );

    const reactionCardClass =
      localReaction === '🔥'
        ? 'react-card-fire'
        : localReaction === '❤️'
        ? 'react-card-heart'
        : localReaction === '😂'
        ? 'react-card-laugh'
        : localReaction === '🥺'
        ? 'react-card-soft'
        : '';

    const particleSymbol =
      localReaction === '🔥'
        ? '🔥'
        : localReaction === '❤️'
        ? '💗'
        : localReaction === '😂'
        ? '✨'
        : localReaction === '🥺'
        ? '💫'
        : null;

    return (
      <div className={`liquid-glass-partner p-6 relative overflow-hidden transition-all duration-300 animate-fadeIn ${reactionCardClass}`}>
        {showBurst && (
          <div key={burstKey} className="pointer-events-none absolute inset-0 overflow-hidden z-10">
            {localReaction === '❤️' && (
              <>
                <span
                  style={{ left: '50%', top: '48%' }}
                  className="absolute text-3xl animate-heart-grow-pop select-none drop-shadow-[0_0_16px_rgba(244,63,94,0.65)]"
                >
                  ❤️
                </span>
                {[
                  { tx: '-38px', ty: '-36px', sym: '💗' },
                  { tx: '38px', ty: '-34px', sym: '💗' },
                  { tx: '-46px', ty: '14px', sym: '✨' },
                  { tx: '46px', ty: '14px', sym: '✨' },
                  { tx: '0px', ty: '-48px', sym: '💖' },
                  { tx: '0px', ty: '36px', sym: '💗' },
                ].map((s, idx) => (
                  <span
                    key={idx}
                    style={{ left: '50%', top: '48%', ['--tx' as any]: s.tx, ['--ty' as any]: s.ty }}
                    className="absolute text-xs animate-heart-shard select-none"
                  >
                    {s.sym}
                  </span>
                ))}
              </>
            )}

            {localReaction === '🥺' && (
              <>
                <span
                  style={{ left: '50%', top: '48%' }}
                  className="absolute text-5xl animate-soft-emoji select-none drop-shadow-[0_0_18px_rgba(167,139,250,0.6)]"
                >
                  🥺
                </span>
                {[
                  { tx: '-42px', ty: '-36px', sym: '✨' },
                  { tx: '42px', ty: '-34px', sym: '💫' },
                  { tx: '-38px', ty: '32px', sym: '💫' },
                  { tx: '38px', ty: '32px', sym: '✨' },
                ].map((s, idx) => (
                  <span
                    key={idx}
                    style={{ left: '50%', top: '48%', ['--tx' as any]: s.tx, ['--ty' as any]: s.ty }}
                    className="absolute text-sm animate-heart-shard select-none"
                  >
                    {s.sym}
                  </span>
                ))}
              </>
            )}

            {localReaction === '😂' && <LaughStickerBurst />}

            {localReaction === '🔥' && (
              <ReactionEffectCanvas reaction="🔥" burstKey={burstKey} />
            )}
          </div>
        )}
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2.5">
            <Avatar
              name={partnerName}
              photoUrl={partner?.photo_url}
              size="sm"
            />
            <span className="font-semibold text-sm text-white">
              Ответ {partnerName}
            </span>
          </div>

          {isExactMatch && (
            <span className="text-[11px] font-semibold text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 rounded-full">
              💞 100% совпадение
            </span>
          )}
        </div>

        <p className="text-base text-neutral-100 leading-relaxed font-normal my-2 whitespace-pre-wrap pl-3.5 border-l-2 border-white/40">
          {partnerAnswer}
        </p>

        {onReact && (
          <div className="mt-4 pt-3 border-t border-white/8 flex items-center justify-end gap-2">
            <div className="flex items-center gap-1.5">
              {REACTIONS.map((emoji) => {
                const isActive = localReaction === emoji;
                return (
                  <button
                    key={emoji}
                    onClick={() => handleReactClick(emoji)}
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm transition-all active:scale-90 ${
                      isActive
                        ? 'bg-white/20 border border-white/40 scale-105 shadow-sm'
                        : 'bg-white/[0.05] border border-white/10 hover:bg-white/12'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. Partner answered, but current user hasn't -> Blind Reveal Locked
  if (partnerAnswered && !myAnswer) {
    return (
      <div className="liquid-glass-partner p-7 relative overflow-hidden">
        {/* Blurred dummy text behind the frosted glass */}
        <div className="select-none blur-md opacity-20 text-sm leading-relaxed pointer-events-none text-white">
          <p>
            Я всегда вспоминаю, как мы гуляли тогда под дождем и не могли наговориться. В тот момент я поняла, что ты особенный человек в моей жизни и больше никого искать не хочется...
          </p>
        </div>

        {/* Lock Overlay */}
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-black/60 backdrop-blur-md">
          <div className="w-11 h-11 rounded-full bg-white/[0.08] border border-white/20 text-white flex items-center justify-center mb-3 shadow-md">
            <Lock className="w-4 h-4 text-neutral-200" strokeWidth={1.5} />
          </div>

          <h4 className="text-base font-semibold text-white mb-1 tracking-tight">
            Ответ {partnerName} скрыт
          </h4>

          <p className="text-xs text-neutral-400 max-w-xs leading-relaxed">
            Ответьте на вопрос, чтобы увидеть ответ {partnerName}.
          </p>
        </div>
      </div>
    );
  }

  // 3. Partner hasn't answered yet
  return (
    <div className="liquid-glass-partner p-6 flex flex-col items-center text-center">
      <div className="w-10 h-10 rounded-full bg-white/[0.06] border border-white/[0.12] text-neutral-300 flex items-center justify-center mb-2.5 shadow-sm">
        <Clock className="w-4 h-4 text-neutral-300" strokeWidth={1.5} />
      </div>

      <h4 className="font-semibold text-sm text-white mb-1">
        {partnerName} ещё пишет ответ
      </h4>

      <p className="text-xs text-neutral-400 max-w-xs mb-3.5 leading-relaxed">
        Как только {partnerName} ответит, ответы откроются.
      </p>

      <button
        onClick={handleNudge}
        disabled={nudged}
        className={`apple-btn-glass text-xs px-4 h-9 font-medium gap-1.5 transition-all ${
          nudged
            ? 'bg-white/[0.14] text-white border-white/30'
            : 'text-neutral-200 hover:text-white'
        }`}
      >
        {nudged ? (
          <>
            <Check className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
            <span>Напоминание отправлено</span>
          </>
        ) : (
          <>
            <Bell className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Напомнить {partnerName}</span>
          </>
        )}
      </button>
    </div>
  );
};
