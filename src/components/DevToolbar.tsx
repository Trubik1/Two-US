import React, { useState } from 'react';
import { Users, RefreshCw, Zap, Wrench, ChevronUp, ChevronDown } from 'lucide-react';
import { tg } from '../utils/telegram.js';

interface DevToolbarProps {
  currentUserId: number;
  onSwitchUser: (userId: number, name: string) => void;
  onMarathonTrigger: () => void;
  onRefreshData: () => void;
}

export const DevToolbar: React.FC<DevToolbarProps> = ({
  currentUserId,
  onSwitchUser,
  onMarathonTrigger,
  onRefreshData,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <aside aria-label="Панель разработчика" className="fixed top-2 left-2 z-50">
      <div className="bg-slate-900/90 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-slate-700/80 text-xs overflow-hidden transition-all max-w-[280px]">
        {/* Toggle header */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-800 transition-colors font-bold text-slate-200"
        >
          <div className="flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-amber-400" />
            <span>Тест-режим для двоих</span>
          </div>
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {/* Panel body */}
        {isOpen && (
          <div className="p-3 border-t border-slate-800 flex flex-col gap-2.5">
            <div className="text-[10px] text-slate-400 leading-normal">
              Переключайтесь между партнерами для мгновенного теста «Слепого ответа»:
            </div>

            {/* Switch User buttons */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => {
                  tg.haptic.impact('light');
                  onSwitchUser(1001, 'Артём');
                }}
                className={`py-1.5 px-2 rounded-xl text-center font-bold transition-all ${
                  currentUserId === 1001
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                👤 Артём
              </button>
              <button
                onClick={() => {
                  tg.haptic.impact('light');
                  onSwitchUser(1002, 'Алиса');
                }}
                className={`py-1.5 px-2 rounded-xl text-center font-bold transition-all ${
                  currentUserId === 1002
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                👤 Алиса
              </button>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
              <button
                onClick={() => {
                  tg.haptic.impact('medium');
                  onMarathonTrigger();
                }}
                className="flex-1 py-1 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold flex items-center justify-center gap-1 text-[11px]"
              >
                <Zap className="w-3 h-3" />
                След. вопрос
              </button>
              <button
                onClick={() => {
                  tg.haptic.impact('light');
                  onRefreshData();
                }}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                title="Обновить данные"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
