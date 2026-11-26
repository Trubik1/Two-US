import React from 'react';

interface TelegramStarIconProps {
  className?: string;
}

export const TelegramStarIcon: React.FC<TelegramStarIconProps> = ({ className = 'w-4 h-4' }) => {
  return (
    <img
      src="/tg-star.webp"
      alt="⭐"
      draggable={false}
      className={`${className} inline-block object-contain select-none pointer-events-none`}
    />
  );
};
