import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, Calendar, Clock, X } from 'lucide-react';
import { ArchiveItem, User } from '../types.js';
import { api } from '../api.js';
import { Avatar } from './Avatar.js';

interface ArchiveViewProps {
  user: User;
  partner: User | null;
  refreshKey?: string | number;
}

let archiveCache: Record<string, ArchiveItem[]> = {};

const PAGE_SIZE = 16;

export const ArchiveView: React.FC<ArchiveViewProps> = ({ user, partner, refreshKey }) => {
  const cacheKey = `${user.id}_default`;
  const initialData = archiveCache[cacheKey] || [];
  const [items, setItems] = useState<ArchiveItem[]>(initialData);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isLoading, setIsLoading] = useState(initialData.length === 0);
  const [search, setSearch] = useState('');
  const [selectedPack, setSelectedPack] = useState('all');
  const [selectedItem, setSelectedItem] = useState<ArchiveItem | null>(null);
  const isFirstMount = useRef(true);

  const fetchArchive = async (searchTerm = '', pack = 'all') => {
    if (!items.length) {
      setIsLoading(true);
    }
    try {
      const res = await api.getArchive(user.id, searchTerm, pack);
      if (res.ok) {
        setItems(res.items);
        if (!searchTerm && pack === 'all') {
          archiveCache[cacheKey] = res.items;
        }
      }
    } catch (err) {
      console.error('Failed to load archive:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      fetchArchive(search, selectedPack);
      return;
    }

    const timer = setTimeout(() => {
      setVisibleCount(PAGE_SIZE);
      fetchArchive(search, selectedPack);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, selectedPack, refreshKey]);

  const partnerName = partner ? partner.first_name : 'Партнер';

  const formatDate = (item: ArchiveItem) => {
    const dateStr = item.my_answer_date || item.partner_answer_date;
    return dateStr
      ? new Intl.DateTimeFormat('ru-RU', {
          day: 'numeric',
          month: 'short',
        }).format(new Date(dateStr))
      : 'Архив';
  };

  return (
    <div className="w-full max-w-lg mx-auto px-4 pb-32 pt-2 flex flex-col gap-4">
      {/* Archive Header */}
      <div className="liquid-glass-accent p-5 sm:p-6 relative overflow-hidden">
        <div className="flex items-center gap-2 mb-2">
          <span className="glass-pill px-3 py-1 text-[11px] font-medium text-neutral-200 flex items-center gap-1.5 shadow-sm">
            <Clock className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />
            <span>История ответов</span>
          </span>
          <span className="text-[11px] text-neutral-400">
            {items.length} сохранено
          </span>
        </div>

        <h2 className="text-2xl font-semibold text-white tracking-tight">
          Архив вопросов
        </h2>
        <p className="text-xs text-neutral-300/80 mt-1 leading-relaxed">
          Нажмите на карточку, чтобы прочитать ответы друг друга.
        </p>

        {/* Search input */}
        <div className="mt-3.5 relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" strokeWidth={1.5} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по вопросам или ответам..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/12 text-xs font-medium text-white placeholder-neutral-500 focus:outline-none focus:border-white/30"
          />
        </div>

        {/* Filter Pills: Strictly 3 visible across width, swipeable horizontally */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-3 pb-0.5 no-scrollbar snap-x snap-mandatory text-xs">
          {[
            { id: 'all', label: 'Все темы' },
            { id: 'daily_free', label: 'Вопрос дня' },
            { id: 'spicy_18', label: '18+ близость' },
            { id: 'psychology_deep', label: 'Психология' },
            { id: 'future_values', label: 'Будущее' },
            { id: 'memories_early', label: 'Свидания' },
            { id: 'fun_quirks', label: 'Быт и юмор' },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setSelectedPack(pill.id)}
              className={`w-[calc((100%-12px)/3)] shrink-0 snap-start px-2 py-2 rounded-full text-[11px] font-medium text-center truncate transition-all ${
                selectedPack === pill.id
                  ? 'bg-white text-black shadow-sm'
                  : 'bg-white/[0.05] text-neutral-300 border border-white/[0.12] hover:bg-white/[0.10]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="liquid-glass p-8 text-center flex flex-col items-center gap-2">
          <Clock className="w-6 h-6 text-neutral-500" strokeWidth={1.5} />
          <h3 className="font-semibold text-sm text-white">Пока нет отвеченных вопросов</h3>
          <p className="text-xs text-neutral-400 max-w-xs leading-relaxed">
            Ответьте на сегодняшний вопрос дня, и он появится здесь.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {items.slice(0, visibleCount).map((item) => {
              const isExactMatch = Boolean(
                item.my_answer &&
                  item.partner_answer &&
                  !item.my_answer.startsWith('🔒 [') &&
                  item.my_answer.trim().length > 0 &&
                  item.my_answer.trim().toLowerCase() === item.partner_answer.trim().toLowerCase()
              );

              return (
                <button
                  key={item.question_id}
                  onClick={() => setSelectedItem(item)}
                  className="aspect-square liquid-glass p-4 flex flex-col justify-between text-left hover:border-white/25 active:scale-[0.98] transition-all"
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="text-[10px] font-medium text-neutral-400 truncate">
                      {item.pack_title}{item.order_num ? ` #${item.order_num}` : ''}
                    </span>
                    {isExactMatch && <span className="text-xs shrink-0">💞</span>}
                  </div>

                  <h4 className="font-semibold text-xs sm:text-[13px] text-white leading-snug line-clamp-4 my-auto py-1">
                    {item.question_text}
                  </h4>

                  <div className="flex items-center justify-between w-full text-[10px] text-neutral-400 pt-2 border-t border-white/8">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-2.5 h-2.5" strokeWidth={1.5} />
                      {formatDate(item)}
                    </span>
                    <span className="text-neutral-300 font-medium">Открыть →</span>
                  </div>
                </button>
              );
            })}
          </div>

          {items.length > visibleCount && (
            <button
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              className="w-full py-3 rounded-2xl bg-white/[0.06] hover:bg-white/[0.10] border border-white/12 text-xs font-semibold text-neutral-200 transition-colors"
            >
              Показать ещё ({items.length - visibleCount})
            </button>
          )}
        </>
      )}

      {/* Detail Modal for Selected Square (Portaled to body to avoid parent transform offset) */}
      {selectedItem && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Детали вопроса"
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSelectedItem(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fadeIn"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="liquid-glass w-full max-w-md p-6 shadow-2xl relative flex flex-col gap-4 border border-white/16 max-h-[85vh] overflow-y-auto no-scrollbar"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedItem(null)}
              aria-label="Закрыть"
              className="absolute right-4 top-4 p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>

            <div className="flex items-center gap-2 pr-8 text-xs text-neutral-400">
              <span>{selectedItem.pack_title}{selectedItem.order_num ? ` #${selectedItem.order_num}` : ''}</span>
              <span>•</span>
              <span>{formatDate(selectedItem)}</span>
            </div>

            <h3 className="text-lg font-semibold text-white leading-snug">
              {selectedItem.question_text}
            </h3>

            <div className="flex flex-col gap-3 pt-2 border-t border-white/10">
              {selectedItem.my_answer && (
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <Avatar name={user.first_name} photoUrl={user.photo_url} size="xs" />
                    <span className="text-xs font-medium text-neutral-300">{user.first_name}</span>
                  </div>
                  <p className="text-sm text-neutral-100 leading-relaxed">{selectedItem.my_answer}</p>
                </div>
              )}

              {selectedItem.partner_answer ? (
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <Avatar name={partnerName} photoUrl={partner?.photo_url} size="xs" />
                    <span className="text-xs font-medium text-neutral-300">{partnerName}</span>
                  </div>
                  <p className="text-sm text-neutral-100 leading-relaxed">{selectedItem.partner_answer}</p>
                </div>
              ) : (
                <div className="text-xs text-neutral-400 italic">
                  {partnerName} ещё не ответил(а)
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
