import React from 'react';
import { Settings2, UserPlus } from 'lucide-react';
import { User, Pair } from '../types.js';
import { Avatar } from './Avatar.js';
import { formatRelationshipDuration } from '../utils/date.js';

interface HeaderProps {
  user: User;
  partner: User | null;
  pair: Pair | null;
  daysTogether: number;
  totalAnswered: number;
  streak?: number;
  recoverableStreak?: number;
  onOpenPairModal: () => void;
  onOpenSettings: () => void;
  onOpenStreak?: () => void;
  onRecoverStreak?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  partner,
  pair,
  daysTogether,
  totalAnswered,
  streak = 0,
  recoverableStreak = 0,
  onOpenPairModal,
  onOpenSettings,
  onOpenStreak,
  onRecoverStreak,
}) => {
  const durationText = formatRelationshipDuration(pair?.relationship_start_date, daysTogether);

  return (
    <header className="w-full pt-3 pb-2 px-4 max-w-lg mx-auto relative z-10">
      <div className="liquid-glass-soft p-3 sm:p-3.5 flex items-center justify-between">
        {/* Avatars and Couple Info */}
        <div className="flex items-center gap-3">
          <div className="flex items-center -space-x-2">
            <Avatar
              name={user.first_name}
              photoUrl={user.photo_url}
              size="md"
            />

            {partner ? (
              <Avatar
                name={partner.first_name}
                photoUrl={partner.photo_url}
                size="md"
              />
            ) : (
              <button
                onClick={onOpenPairModal}
                className="w-10 h-10 rounded-full border border-dashed border-white/20 bg-white/[0.04] flex items-center justify-center text-neutral-400 hover:text-white hover:border-white/40 transition-colors"
                title="Пригласить партнера"
              >
                <UserPlus className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}
          </div>

          <div className="flex flex-col justify-center">
            <div className="flex items-center gap-1.5 font-semibold text-sm tracking-tight text-white leading-tight">
              <span>{user.first_name}</span>
              <span className="text-neutral-500 font-light">&</span>
              <span>{partner ? partner.first_name : 'Ожидание пары'}</span>
            </div>
            <div className="text-[11px] text-neutral-400 font-medium flex items-center gap-1.5 mt-0.5">
              {partner ? (
                <>
                  <span>{durationText}</span>
                  <span className="text-neutral-600">·</span>
                  <span>{totalAnswered} в архиве</span>
                  {streak >= 1 ? (
                    <>
                      <span className="text-neutral-600">·</span>
                      <button
                        onClick={onOpenStreak}
                        aria-label="Открыть серию дней"
                        className="text-amber-300 font-semibold hover:text-amber-200 active:scale-95 transition-all inline-flex items-center gap-0.5"
                      >
                        <span>🔥</span>
                        <span>{streak} дн.</span>
                      </button>
                    </>
                  ) : recoverableStreak >= 1 && onRecoverStreak ? (
                    <>
                      <span className="text-neutral-600">·</span>
                      <button
                        onClick={onRecoverStreak}
                        aria-label="Восстановить серию"
                        className="text-sky-300 font-semibold hover:text-sky-200 active:scale-95 transition-all inline-flex items-center gap-0.5"
                      >
                        <span>🧊</span>
                        <span>Спасти {recoverableStreak} дн.</span>
                      </button>
                    </>
                  ) : null}
                </>
              ) : (
                <span className="text-neutral-400">Ссылка для пары готова</span>
              )}
            </div>
          </div>
        </div>

        {/* Settings Button */}
        <button
          onClick={onOpenSettings}
          className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-neutral-300 hover:text-white hover:bg-white/[0.12] transition-colors shadow-sm"
          aria-label="Настройки"
        >
          <Settings2 className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>
    </header>
  );
};
