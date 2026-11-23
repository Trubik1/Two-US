import React from 'react';
import { Palette, Sparkles } from 'lucide-react';
import { tg } from '../utils/telegram.js';

export type DesignStyle = 'editorial' | 'velvet' | 'swiss' | 'hygge' | 'neobrutal';

export interface StyleOption {
  id: DesignStyle;
  num: number;
  name: string;
  subtitle: string;
  accent: string;
  bg: string;
}

export const STYLE_OPTIONS: StyleOption[] = [
  {
    id: 'editorial',
    num: 1,
    name: '1. Kinfolk',
    subtitle: 'Книжный / Лён',
    accent: '#8B3A3A',
    bg: '#FAF7F2',
  },
  {
    id: 'velvet',
    num: 2,
    name: '2. Dark Velvet',
    subtitle: 'Ночной нуар / Вино',
    accent: '#9E2A38',
    bg: '#09090C',
  },
  {
    id: 'swiss',
    num: 3,
    name: '3. Swiss Clean',
    subtitle: 'Премиум минимал',
    accent: '#18181B',
    bg: '#F4F4F6',
  },
  {
    id: 'hygge',
    num: 4,
    name: '4. Hygge Clay',
    subtitle: 'Теплая глина / Уют',
    accent: '#C86D51',
    bg: '#F5EFE6',
  },
  {
    id: 'neobrutal',
    num: 5,
    name: '5. Lovepop',
    subtitle: 'Neo-Brutal / Драйв',
    accent: '#FF2E93',
    bg: '#FFF5F9',
  },
];

interface StyleSwitcherProps {
  currentStyle: DesignStyle;
  onSelectStyle: (style: DesignStyle) => void;
}

export const StyleSwitcher: React.FC<StyleSwitcherProps> = ({ currentStyle, onSelectStyle }) => {
  return (
    <div className="w-full max-w-lg mx-auto px-4 pt-3 pb-1">
      <div className="theme-card p-2 sm:p-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--app-muted)]">
            <Palette className="w-3.5 h-3.5 text-[var(--app-accent)]" />
            <span>Выберите стиль дизайна (5 вариантов):</span>
          </div>
          <span className="text-[10px] text-[var(--app-muted)] hidden sm:inline">
            Кликните для предпросмотра
          </span>
        </div>

        {/* 5 Variant Chips */}
        <div className="grid grid-cols-5 gap-1 text-center">
          {STYLE_OPTIONS.map((style) => {
            const isActive = currentStyle === style.id;
            return (
              <button
                key={style.id}
                onClick={() => {
                  tg.haptic.impact('medium');
                  onSelectStyle(style.id);
                }}
                className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center transition-all ${
                  isActive
                    ? 'ring-2 ring-[var(--app-accent)] font-extrabold shadow-sm bg-[var(--app-card-soft)] scale-[1.02]'
                    : 'opacity-70 hover:opacity-100 hover:bg-[var(--app-card-soft)]'
                }`}
                title={style.subtitle}
              >
                <div
                  className="w-3.5 h-3.5 rounded-full mb-1 border border-black/10 shadow-sm"
                  style={{ backgroundColor: style.accent }}
                />
                <span className="text-[10px] font-bold leading-tight truncate w-full text-[var(--app-text)]">
                  {style.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
