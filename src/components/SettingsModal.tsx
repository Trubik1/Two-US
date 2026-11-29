import React, { useState } from 'react';
import { X, Shield, RefreshCw, Bell, FileText, HelpCircle } from 'lucide-react';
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
  onToggleNotifications?: (enabled: boolean) => Promise<void> | void;
  onResetPair: () => void;
  onOpenAdmin?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  user,
  pair,
  onToggleNotifications,
  onResetPair,
  onOpenAdmin,
}) => {
  const [subView, setSubView] = useState<'main' | 'privacy' | 'support'>('main');
  const [notifSaving, setNotifSaving] = useState(false);

  if (!isOpen) return null;

  const notificationsEnabled = user.notifications_enabled !== false;

  const handleToggleNotif = async () => {
    if (!onToggleNotifications || notifSaving) return;
    setNotifSaving(true);
    tg.haptic.impact('light');
    try {
      await onToggleNotifications(!notificationsEnabled);
    } finally {
      setNotifSaving(false);
    }
  };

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
      <div className="liquid-glass w-full max-w-md p-6 shadow-2xl relative flex flex-col gap-4 border border-white/14">
        <button
          onClick={() => {
            setSubView('main');
            onClose();
          }}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        {subView === 'privacy' ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-lg font-semibold text-white">Политика приватности</h3>
            <div className="text-xs text-neutral-300 leading-relaxed space-y-2 max-h-64 overflow-y-auto pr-1">
              <p>Two Us хранит только данные, необходимые для работы вашей пары: Telegram ID, имя, аватар, ответы на вопросы и историю покупок паков.</p>
              <p>Ваши ответы видны только вам и вашему подключённому партнёру. Мы не передаём переписку третьим лицам и не публикуем её.</p>
              <p>При разрыве связи с партнёром в настройках история ответов пары удаляется.</p>
            </div>
            <button
              onClick={() => setSubView('main')}
              className="w-full py-2.5 rounded-xl bg-white text-black text-xs font-semibold"
            >
              Назад в настройки
            </button>
          </div>
        ) : subView === 'support' ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-lg font-semibold text-white">Поддержка и возврат</h3>
            <div className="text-xs text-neutral-300 leading-relaxed space-y-2">
              <p>Если возникли вопросы по оплате Telegram Stars или работе бота, используйте команды прямо в чате с ботом <b>@two_us_bot</b>:</p>
              <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 font-mono text-[11px] text-neutral-200 space-y-1">
                <div>/paysupport — вопросы по оплате Stars</div>
                <div>/support текст — написать в поддержку</div>
              </div>
              <p className="text-neutral-400">Обращения доставляются администратору конфиденциально.</p>
            </div>
            <button
              onClick={() => setSubView('main')}
              className="w-full py-2.5 rounded-xl bg-white text-black text-xs font-semibold"
            >
              Назад в настройки
            </button>
          </div>
        ) : (
          <>
            <div>
              <h3 className="text-xl font-semibold text-white tracking-tight">
                Настройки
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Приватность, уведомления и статус пары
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

            {/* Daily Reminders Toggle */}
            <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.10] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-neutral-300" strokeWidth={1.5} />
                <div>
                  <div className="text-xs font-semibold text-white">Напоминания в боте</div>
                  <div className="text-[11px] text-neutral-400">О новых вопросах дня</div>
                </div>
              </div>
              <button
                onClick={handleToggleNotif}
                disabled={notifSaving}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 flex items-center ${
                  notificationsEnabled ? 'bg-white justify-end' : 'bg-white/15 justify-start'
                }`}
                aria-label="Переключить напоминания"
              >
                <span className={`w-5 h-5 rounded-full transition-transform ${notificationsEnabled ? 'bg-black' : 'bg-neutral-300'}`} />
              </button>
            </div>

            {/* Trust Links */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setSubView('privacy')}
                className="py-2.5 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-neutral-300 flex items-center justify-center gap-1.5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Приватность</span>
              </button>
              <button
                onClick={() => setSubView('support')}
                className="py-2.5 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-neutral-300 flex items-center justify-center gap-1.5 transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Поддержка</span>
              </button>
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
          </>
        )}
      </div>
    </div>
  );
};
