import React, { useState, useEffect } from 'react';
import { X, Shield, RefreshCw, Zap, Eye, RotateCcw, Unlock, UserX, Check, AlertCircle } from 'lucide-react';
import { User, Pair } from '../types.js';
import { api } from '../api.js';
import { tg } from '../utils/telegram.js';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  pair: Pair | null;
  partner: User | null;
  onRefreshData: () => void;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  user,
  pair,
  partner,
  onRefreshData,
}) => {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [targetQuestionIndex, setTargetQuestionIndex] = useState<number>(pair?.current_question_index || 1);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadStats();
      if (pair?.current_question_index) {
        setTargetQuestionIndex(pair.current_question_index);
      }
    }
  }, [isOpen, pair?.current_question_index]);

  const loadStats = async () => {
    try {
      const res = await api.adminGetStats(user.id);
      if (res.ok && res.stats) {
        setStats(res.stats);
      }
    } catch {}
  };

  const notifySuccess = (msg: string) => {
    tg.haptic.notification('success');
    setStatusMessage(msg);
    setErrorMessage(null);
    setTimeout(() => setStatusMessage(null), 4000);
    onRefreshData();
  };

  const notifyError = (msg: string) => {
    tg.haptic.notification('error');
    setErrorMessage(msg);
    setTimeout(() => setErrorMessage(null), 4000);
  };

  const handleSetQuestion = async () => {
    if (!pair?.id) return notifyError('Сначала подключите пару');
    setLoading(true);
    try {
      const res = await api.adminSetQuestion(user.id, pair.id, targetQuestionIndex);
      if (res.ok) {
        notifySuccess(`Вопрос успешно установлен на #${targetQuestionIndex}`);
      } else {
        notifyError(res.error || 'Ошибка');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetMyAnswer = async () => {
    if (!pair?.id) return notifyError('Пара не подключена');
    setLoading(true);
    try {
      const res = await api.adminResetAnswers(user.id, pair.id, undefined, user.id);
      if (res.ok) {
        notifySuccess('Ваш ответ сброшен! Можно ответить заново.');
      } else {
        notifyError(res.error || 'Ошибка');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetPartnerAnswer = async () => {
    if (!pair?.id || !partner?.id) return notifyError('Партнер не подключен');
    setLoading(true);
    try {
      const res = await api.adminResetAnswers(user.id, pair.id, undefined, partner.id);
      if (res.ok) {
        notifySuccess('Ответ партнера сброшен.');
      } else {
        notifyError(res.error || 'Ошибка');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForceReveal = async () => {
    if (!pair?.id) return notifyError('Пара не подключена');
    setLoading(true);
    try {
      const res = await api.adminForceReveal(user.id, pair.id, pair.current_question_index);
      if (res.ok) {
        notifySuccess('Ответы принудительно раскрыты!');
      } else {
        notifyError(res.error || 'Ошибка');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUnlockPacks = async () => {
    if (!pair?.id) return notifyError('Пара не подключена');
    setLoading(true);
    try {
      const res = await api.adminUnlockAllPacks(user.id, pair.id);
      if (res.ok) {
        notifySuccess('Все 5 платных паков бесплатно разблокированы!');
      } else {
        notifyError(res.error || 'Ошибка');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetPair = async () => {
    if (!pair?.id) return notifyError('Пара не подключена');
    if (!window.confirm('Точно расформировать пару и сбросить все ответы?')) return;
    setLoading(true);
    try {
      const res = await api.adminResetPair(user.id, pair.id);
      if (res.ok) {
        notifySuccess('Пара расформирована. Вы на экране онбординга!');
        onClose();
      } else {
        notifyError(res.error || 'Ошибка');
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-2xl animate-fadeIn">
      <div className="liquid-glass w-full max-w-md p-6 max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl relative border-white/20">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>

        {/* Header */}
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/16 flex items-center justify-center text-white">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white tracking-tight">
              Админ-панель TwoUS
            </h3>
            <p className="text-[10px] text-neutral-400">
              Доступ предоставлен для @{user.username || 'Trubik1'}
            </p>
          </div>
        </div>

        {/* Status Alerts */}
        {statusMessage && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 mb-3">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 mb-3">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* System Stats Card */}
        {stats && (
          <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-white/[0.03] border border-white/8 text-center mb-4">
            <div>
              <div className="text-[10px] text-neutral-400">Пользователи</div>
              <div className="text-sm font-bold text-white mt-0.5">{stats.totalUsers}</div>
            </div>
            <div>
              <div className="text-[10px] text-neutral-400">Пары</div>
              <div className="text-sm font-bold text-white mt-0.5">{stats.totalPairs}</div>
            </div>
            <div>
              <div className="text-[10px] text-neutral-400">Ответы</div>
              <div className="text-sm font-bold text-white mt-0.5">{stats.totalAnswers}</div>
            </div>
          </div>
        )}

        {/* Pair info summary */}
        <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/12 text-xs flex flex-col gap-1.5 mb-4">
          <div className="flex justify-between items-center text-neutral-300">
            <span>Статус пары:</span>
            <span className="font-semibold text-white">
              {pair ? (pair.user2_id ? 'В паре' : 'Ожидает согласия') : 'Не подключена'}
            </span>
          </div>
          {pair && (
            <>
              <div className="flex justify-between items-center text-neutral-400 text-[11px]">
                <span>Код пары:</span>
                <span className="font-mono text-white select-all">{pair.invite_code}</span>
              </div>
              <div className="flex justify-between items-center text-neutral-400 text-[11px]">
                <span>Текущий вопрос:</span>
                <span className="text-white">#{pair.current_question_index}</span>
              </div>
              {partner && (
                <div className="flex justify-between items-center text-neutral-400 text-[11px]">
                  <span>Партнер:</span>
                  <span className="text-white">{partner.first_name} (@{partner.username || 'нет'})</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Section 1: Question Controls */}
        <div className="flex flex-col gap-2.5 mb-4">
          <label className="text-[11px] font-semibold text-neutral-300 uppercase tracking-wider">
            1. Управление вопросами
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={160}
              value={targetQuestionIndex}
              onChange={(e) => setTargetQuestionIndex(Number(e.target.value))}
              placeholder="Номер (1-160)"
              className="w-28 px-3 py-2 rounded-xl bg-black/40 border border-white/14 text-xs font-semibold text-white outline-none"
            />
            <button
              onClick={handleSetQuestion}
              disabled={loading || !pair}
              className="flex-1 py-2 px-3 rounded-xl bg-white/[0.08] hover:bg-white/14 border border-white/16 text-xs font-semibold text-white transition-colors disabled:opacity-40"
            >
              Перейти к вопросу
            </button>
          </div>
        </div>

        {/* Section 2: Answer Controls */}
        <div className="flex flex-col gap-2 mb-4">
          <label className="text-[11px] font-semibold text-neutral-300 uppercase tracking-wider">
            2. Ответы и слепой режим
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleResetMyAnswer}
              disabled={loading || !pair}
              className="py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/12 text-xs font-medium text-neutral-200 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить мой ответ</span>
            </button>
            <button
              onClick={handleResetPartnerAnswer}
              disabled={loading || !pair || !partner}
              className="py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/12 text-xs font-medium text-neutral-200 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить ответ партнера</span>
            </button>
          </div>

          <button
            onClick={handleForceReveal}
            disabled={loading || !pair}
            className="w-full py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/14 border border-white/16 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Принудительно снять блюр (Reveal)</span>
          </button>
        </div>

        {/* Section 3: Testing Tools */}
        <div className="flex flex-col gap-2 mb-4">
          <label className="text-[11px] font-semibold text-neutral-300 uppercase tracking-wider">
            3. Магазин и паки
          </label>
          <button
            onClick={handleUnlockPacks}
            disabled={loading || !pair}
            className="w-full py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/12 text-xs font-medium text-neutral-200 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Unlock className="w-3.5 h-3.5 text-amber-300" />
            <span>Разблокировать все 5 паков (Stars Bypass)</span>
          </button>
        </div>

        {/* Section 4: Pair Reset */}
        <div className="flex flex-col gap-2 pt-2 border-t border-white/8">
          <button
            onClick={handleResetPair}
            disabled={loading || !pair}
            className="w-full py-2.5 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <UserX className="w-3.5 h-3.5" />
            <span>Полностью расформировать пару (Unlink)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
