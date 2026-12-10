import React, { useState } from 'react';
import { X, Shield, RefreshCw, Bell, FileText, HelpCircle, Trash2, ScrollText } from 'lucide-react';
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
  const [subView, setSubView] = useState<'main' | 'privacy' | 'terms' | 'support'>('main');
  const [confirmAction, setConfirmAction] = useState<'unlink' | 'delete' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [notifSaving, setNotifSaving] = useState(false);

  if (!isOpen) return null;

  const isAdmin = Boolean(
    user.is_admin ||
    (user.username && user.username.toLowerCase() === 'trubik1') ||
    user.id === 1001
  );

  const notificationsEnabled = user.notifications_enabled !== false;

  const closeAll = () => {
    setSubView('main');
    setConfirmAction(null);
    onClose();
  };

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

  const handleConfirmedAction = async () => {
    if (!confirmAction || actionLoading) return;
    setActionLoading(true);
    tg.haptic.notification('warning');
    try {
      if (confirmAction === 'unlink') {
        await api.unlinkPair(user.id);
      } else if (confirmAction === 'delete') {
        await api.deleteAccount(user.id);
      }
      onResetPair();
      closeAll();
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Настройки"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') closeAll();
      }}
      onClick={closeAll}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xl animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass w-full max-w-md p-6 shadow-2xl relative flex flex-col gap-4 border border-white/14"
      >
        <button
          onClick={closeAll}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Закрыть"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        {confirmAction ? (
          <div className="flex flex-col gap-3.5 pt-1">
            <h3 className="text-lg font-semibold text-white">
              {confirmAction === 'delete' ? 'Удалить аккаунт и данные?' : 'Разорвать связь с партнёром?'}
            </h3>
            <p className="text-xs text-neutral-300 leading-relaxed">
              {confirmAction === 'delete'
                ? 'Ваш профиль, все ответы и история текущей пары будут безвозвратно удалены.'
                : 'Текущая пара будет расформирована, а совместная история ответов сброшена.'}
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => setConfirmAction(null)}
                disabled={actionLoading}
                className="py-2.5 rounded-xl bg-white/[0.06] border border-white/12 text-xs font-semibold text-neutral-200 hover:bg-white/10"
              >
                Отмена
              </button>
              <button
                onClick={handleConfirmedAction}
                disabled={actionLoading}
                className="py-2.5 rounded-xl bg-rose-500/85 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {actionLoading ? 'Удаление...' : confirmAction === 'delete' ? 'Удалить навсегда' : 'Разорвать'}
              </button>
            </div>
          </div>
        ) : subView === 'privacy' ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-lg font-semibold text-white">Политика приватности</h3>
            <div className="text-xs text-neutral-300 leading-relaxed space-y-2 max-h-64 overflow-y-auto pr-1">
              <p>Two Us хранит только данные, необходимые для работы вашей пары: Telegram ID, имя, аватар, ответы на вопросы и историю покупок паков.</p>
              <p>Ваши ответы видны только вам и вашему подключённому партнёру. Мы не передаём переписку третьим лицам и не публикуем её.</p>
              <p>Вы можете полностью удалить свой аккаунт и все связанные ответы прямо в этом меню настроек.</p>
            </div>
            <button
              onClick={() => setSubView('main')}
              className="w-full py-2.5 rounded-xl bg-white text-black text-xs font-semibold"
            >
              Назад в настройки
            </button>
          </div>
        ) : subView === 'terms' ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-lg font-semibold text-white">Условия использования</h3>
            <div className="text-xs text-neutral-300 leading-relaxed space-y-2 max-h-64 overflow-y-auto pr-1">
              <p>Сервис Two Us предоставляется для личного общения пар внутри Telegram.</p>
              <p>Цифровые товары (тематические паки вопросов, марафон, тайный вопрос) оплачиваются через Telegram Stars и открываются для вашей текущей пары сразу после подтверждения оплаты.</p>
              <p>По вопросам возврата и спорных списаний используйте команду /paysupport в боте @two_us_bot.</p>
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
                {user.username && (
                  <div className="text-xs text-neutral-400 truncate">
                    @{user.username}
                  </div>
                )}
              </div>
            </div>

            {/* Daily Reminders Toggle */}
            <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.10] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-neutral-300 shrink-0" strokeWidth={1.5} />
                <div>
                  <div className="text-xs font-semibold text-white">Напоминания в боте</div>
                  <div className="text-[11px] text-neutral-400">О новых вопросах дня</div>
                </div>
              </div>
              <button
                onClick={handleToggleNotif}
                disabled={notifSaving}
                className={`relative w-11 h-6 rounded-full transition-colors duration-300 p-0.5 flex items-center shrink-0 ${
                  notificationsEnabled ? 'bg-white' : 'bg-white/15'
                }`}
                aria-label="Переключить напоминания"
              >
                <span
                  className={`w-5 h-5 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    notificationsEnabled ? 'translate-x-5 bg-black' : 'translate-x-0 bg-neutral-300'
                  }`}
                />
              </button>
            </div>

            {/* Trust Links */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => setSubView('privacy')}
                className="py-2.5 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-medium text-neutral-300 flex items-center justify-center gap-1 transition-colors"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Приватность</span>
              </button>
              <button
                onClick={() => setSubView('terms')}
                className="py-2.5 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-medium text-neutral-300 flex items-center justify-center gap-1 transition-colors"
              >
                <ScrollText className="w-3.5 h-3.5 shrink-0" />
                <span>Условия</span>
              </button>
              <button
                onClick={() => setSubView('support')}
                className="py-2.5 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] font-medium text-neutral-300 flex items-center justify-center gap-1 transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Поддержка</span>
              </button>
            </div>

            {/* Admin Panel Entry (Only for @Trubik1) */}
            {isAdmin && onOpenAdmin && (
              <button
                onClick={() => {
                  tg.haptic.impact('medium');
                  closeAll();
                  onOpenAdmin();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-white/[0.08] hover:bg-white/14 border border-white/20 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Shield className="w-4 h-4 text-amber-300" />
                <span>⚙️ Панель администратора (@Trubik1)</span>
              </button>
            )}

            {/* Unlink & Delete Account */}
            <div className="flex flex-col gap-2">
              {pair && (
                <button
                  onClick={() => setConfirmAction('unlink')}
                  className="w-full py-2.5 px-4 rounded-xl border border-neutral-800 text-neutral-400 hover:text-amber-300 hover:border-amber-500/30 hover:bg-amber-500/5 active:scale-[0.99] transition-all text-xs font-medium flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Разорвать связь с партнером</span>
                </button>
              )}
              <button
                onClick={() => setConfirmAction('delete')}
                className="w-full py-2.5 px-4 rounded-xl border border-neutral-800/80 text-neutral-500 hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/5 active:scale-[0.99] transition-all text-xs font-medium flex items-center justify-center gap-2"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Удалить аккаунт и данные</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
