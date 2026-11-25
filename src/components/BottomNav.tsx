import React from 'react';
import { MessageCircle, Clock, Sparkles, Users } from 'lucide-react';
import { tg } from '../utils/telegram.js';

export type NavTab = 'today' | 'archive' | 'store' | 'pair';

interface BottomNavProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  hasUnansweredToday?: boolean;
  continuousIndex?: number;
  isDragging?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onSelectTab,
  hasUnansweredToday = false,
  continuousIndex,
  isDragging = false,
}) => {
  const tabs = [
    {
      id: 'today' as NavTab,
      label: 'Вопрос',
      icon: MessageCircle,
      badge: hasUnansweredToday,
    },
    {
      id: 'archive' as NavTab,
      label: 'История',
      icon: Clock,
    },
    {
      id: 'store' as NavTab,
      label: 'Темы',
      icon: Sparkles,
    },
    {
      id: 'pair' as NavTab,
      label: 'Пара',
      icon: Users,
    },
  ];

  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === currentTab));
  const pillIndex = continuousIndex !== undefined ? continuousIndex : activeIndex;

  return (
    <div className="fixed bottom-6 inset-x-0 mx-auto max-w-sm z-40 px-5 pointer-events-none">
      <nav className="liquid-glass-dock relative px-1.5 py-1 pointer-events-auto overflow-hidden">
        <div className="relative grid grid-cols-4 w-full items-center">
          {/* Animated Sliding Liquid Glass Pill */}
          <div
            className="absolute inset-y-0 left-0 pointer-events-none p-0.5"
            style={{
              width: '25%',
              transform: `translateX(${pillIndex * 100}%)`,
              transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <div className="w-full h-full liquid-glass-dock-pill rounded-full" />
          </div>

          {/* Tab Buttons */}
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = currentTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => {
                  tg.haptic.selection();
                  onSelectTab(tab.id);
                }}
                className={`col-span-1 relative z-10 flex flex-col items-center justify-center py-2 px-1 transition-colors duration-150 ${
                  isActive ? 'text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icon
                    className="w-[18px] h-[18px] transition-transform duration-200"
                    strokeWidth={isActive ? 1.8 : 1.5}
                  />
                  {tab.badge && !isActive && (
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-white shadow-sm" />
                  )}
                </div>
                <span
                  className={`text-[10px] mt-1 tracking-tight transition-all duration-150 ${
                    isActive ? 'font-semibold text-white' : 'font-medium'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
