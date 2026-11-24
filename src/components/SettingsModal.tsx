import React from 'react';
import { X, Shield, RefreshCw } from 'lucide-react';
import { User, Pair } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';
import { Avatar } from './Avatar.js';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  pair: Pair | null;
  partner: User | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onResetPair: () => void;
  onOpenAdmin?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  user,
  pair,
  onResetPair,
  onOpenAdmin,
}) => {
  if (!isOpen) return null;

  const isAdmin = Boolean(
    user.is_admin ||
    (user.username && user.username.toLowerCase() === 'trubik1') ||
    user.id === 1001
  );

  const handleUnlink = async () => {
    if (window.confirm('Вы уверены, что хотите отвязать текущую пару? Это сбросит совместную историю.')) {
      tg.haptic.notification('warning');
      await api.unlinkPair(user.id);
      onResetPair();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xl animate-fadeIn">
      <div className="liquid-glass w-full max-w-md p-6 shadow-2xl relative flex flex-col gap-5 border border-white/14">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <div>
          <h3 className="text-xl font-semibold text-white tracking-tight">
            Настройки
          </h3>
          <p className="text-xs text-neutral-400 mt-0.5">
            Приватность, аккаунт и статус пары
          </p>
        </div>

        {/* User Profile Card */}
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.10] flex items-center gap-3.5 shadow-sm">
          <Avatar
            name={user.first_name}
            photoUrl={user.photo_url}
            size="lg"
          />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-sm text-white truncate">
              {user.first_name} {user.last_name || ''}
            </div>
            <div className="text-xs text-neutral-400">
              ID: {user.id} {user.username ? `@${user.username}` : ''}
            </div>
          </div>
          <span className="text-[10px] text-neutral-300 bg-white/[0.08] border border-white/[0.12] px-2.5 py-0.5 rounded-full font-medium">
            Активен
          </span>
        </div>

        {/* Privacy & Telegram Stars info */}
        <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex flex-col gap-2 text-xs text-neutral-400">
          <div className="flex items-center gap-1.5 font-medium text-neutral-200">
            <Shield className="w-4 h-4 text-neutral-300" strokeWidth={1.5} />
            <span>Шифрование и Telegram Stars</span>
          </div>
          <p className="leading-relaxed text-[11px] text-neutral-400">
            Все ответы взаимно скрыты (Blind Reveal) и шифруются. Платежи за тематические паки проводятся официально через нативный шлюз Telegram Stars (XTR).
          </p>
        </div>

        {/* Admin Panel Entry (Only for @Trubik1) */}
        {isAdmin && onOpenAdmin && (
          <button
            onClick={() => {
              tg.haptic.impact('medium');
              onClose();
              onOpenAdmin();
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-white/[0.08] hover:bg-white/14 border border-white/20 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <Shield className="w-4 h-4 text-amber-300" />
            <span>⚙️ Панель администратора (@Trubik1)</span>
          </button>
        )}

        {/* Unlink pair button */}
        {pair && (
          <button
            onClick={handleUnlink}
            className="w-full py-2.5 px-4 rounded-xl border border-neutral-800 text-neutral-400 hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/5 active:scale-[0.99] transition-all text-xs font-medium flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Разорвать связь с партнером</span>
          </button>
        )}
      </div>
    </div>
  );
};
