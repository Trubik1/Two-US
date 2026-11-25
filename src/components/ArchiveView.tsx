import React, { useState, useEffect, useRef } from 'react';
import { Search, Calendar, Clock } from 'lucide-react';
import { ArchiveItem, User } from '../types.js';
import { api } from '../api.js';
import { Avatar } from './Avatar.js';

interface ArchiveViewProps {
  user: User;
  partner: User | null;
  refreshKey?: string | number;
}

let archiveCache: Record<string, ArchiveItem[]> = {};

export const ArchiveView: React.FC<ArchiveViewProps> = ({ user, partner, refreshKey }) => {
  const cacheKey = `${user.id}_default`;
  const initialData = archiveCache[cacheKey] || [];
  const [items, setItems] = useState<ArchiveItem[]>(initialData);
  const [isLoading, setIsLoading] = useState(initialData.length === 0);
  const [search, setSearch] = useState('');
  const [selectedPack, setSelectedPack] = useState('all');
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
      fetchArchive(search, selectedPack);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, selectedPack, refreshKey]);

  const partnerName = partner ? partner.first_name : 'Партнер';

  return (
    <div className="w-full max-w-lg mx-auto px-4 pb-32 pt-2 flex flex-col gap-4">
      {/* Archive Header */}
      <div className="liquid-glass-accent p-6 sm:p-7 relative overflow-hidden">
        <div className="flex items-center gap-2 mb-2">
          <span className="glass-pill px-3 py-1 text-[11px] font-medium text-neutral-200 flex items-center gap-1.5 shadow-sm">
            <Clock className="w-3.5 h-3.5 text-neutral-300" strokeWidth={1.5} />
            <span>История ответов</span>
          </span>
          <span className="text-[11px] text-neutral-400">
            {items.length} сохранено
          </span>
        </div>

        <h2 className="text-2xl sm:text-[26px] font-semibold text-white tracking-tight">
          Архив вопросов
        </h2>
        <p className="text-xs text-neutral-300/80 mt-1.5 leading-relaxed">
          Совместные ответы, мысли и воспоминания, накопленные за время отношений.
        </p>

        {/* Search input */}
        <div className="mt-4 relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" strokeWidth={1.5} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по вопросам или ответам..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/12 text-xs font-medium text-white placeholder-neutral-500 focus:outline-none focus:border-white/30"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-3.5 pb-1 no-scrollbar text-xs">
          {[
            { id: 'all', label: 'Все темы' },
            { id: 'daily_free', label: 'Вопрос дня' },
            { id: 'spicy_18', label: '18+ и близость' },
            { id: 'psychology_deep', label: 'Психология' },
            { id: 'future_values', label: 'Планы и будущее' },
            { id: 'memories_early', label: 'Первые свидания' },
            { id: 'fun_quirks', label: 'Быт и юмор' },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setSelectedPack(pill.id)}
              className={`px-3 py-1.5 rounded-xl whitespace-nowrap text-xs font-medium transition-colors ${
                selectedPack === pill.id
                  ? 'bg-white text-black shadow-sm'
                  : 'bg-white/[0.05] border border-white/10 text-neutral-300 hover:text-white'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Archive List */}
      {isLoading ? (
        <div className="flex items-center justify-center p-12 text-neutral-500">
          <div className="w-5 h-5 border-2 border-white/80 border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : items.length === 0 ? (
        <div className="liquid-glass p-8 text-center flex flex-col items-center">
          <Clock className="w-7 h-7 text-neutral-400 mb-2" strokeWidth={1.5} />
          <h3 className="font-semibold text-base text-white">
            Пока нет сохраненных ответов
          </h3>
          <p className="text-xs text-neutral-400 mt-1 max-w-xs">
            Как только оба партнера ответят на вопрос дня, карточка появится здесь.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => {
            const dateStr = item.my_answer_date || item.partner_answer_date;
            const formattedDate = dateStr
              ? new Intl.DateTimeFormat('ru-RU', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }).format(new Date(dateStr))
              : 'Архив';

            return (
              <div
                key={item.question_id}
                className="liquid-glass p-5 sm:p-6 flex flex-col gap-3.5 shadow-sm"
              >
                {/* Card meta */}
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-neutral-300 text-xs">
                    {item.pack_title}
                  </span>
                  <span className="flex items-center gap-1 text-neutral-400 text-[11px]">
                    <Calendar className="w-3 h-3" strokeWidth={1.5} />
                    {formattedDate}
                  </span>
                </div>

                {/* Question */}
                <h4 className="font-semibold text-base sm:text-lg text-white leading-snug tracking-tight">
                  {item.question_text}
                </h4>

                {/* Both Answers */}
                <div className="flex flex-col gap-2.5 pt-2 border-t border-white/6">
                  {/* My Answer */}
                  {item.my_answer && (
                    <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/8 flex flex-col gap-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Avatar
                          name={user.first_name}
                          photoUrl={user.photo_url}
                          size="xs"
                        />
                        <span className="text-[11px] font-medium text-neutral-300">
                          {user.first_name}
                        </span>
                      </div>
                      <p className="text-sm text-neutral-100 leading-relaxed pl-1">
                        {item.my_answer}
                      </p>
                    </div>
                  )}

                  {/* Partner Answer */}
                  {item.partner_answer ? (
                    <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/8 flex flex-col gap-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Avatar
                          name={partnerName}
                          photoUrl={partner?.photo_url}
                          size="xs"
                        />
                        <span className="text-[11px] font-medium text-neutral-300">
                          {partnerName}
                        </span>
                      </div>
                      <p className="text-sm text-neutral-100 leading-relaxed pl-1">
                        {item.partner_answer}
                      </p>
                    </div>
                  ) : (
                    <div className="text-[11px] text-neutral-400 italic">
                      {partnerName} ещё не ответил(а)
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
