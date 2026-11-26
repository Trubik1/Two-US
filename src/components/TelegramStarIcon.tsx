import React from 'react';

interface TelegramStarIconProps {
  className?: string;
}

export const TelegramStarIcon: React.FC<TelegramStarIconProps> = ({ className = 'w-4 h-4' }) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="tgStarGrad" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE159" />
          <stop offset="55%" stopColor="#FFB800" />
          <stop offset="100%" stopColor="#FF8A00" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.25C12.56 2.25 13.07 2.57 13.32 3.08L15.42 7.34L20.12 8.02C20.68 8.1 21.14 8.5 21.31 9.04C21.48 9.58 21.33 10.17 20.93 10.56L17.53 13.87L18.33 18.55C18.43 19.11 18.2 19.68 17.74 20.01C17.28 20.34 16.67 20.39 16.17 20.12L11.97 17.91L7.77 20.12C7.27 20.39 6.66 20.34 6.2 20.01C5.74 19.68 5.51 19.11 5.61 18.55L6.41 13.87L3.01 10.56C2.61 10.17 2.46 9.58 2.63 9.04C2.8 8.5 3.26 8.1 3.82 8.02L8.52 7.34L10.62 3.08C10.87 2.57 11.38 2.25 11.94 2.25H12Z"
        fill="url(#tgStarGrad)"
      />
      <path
        d="M12 4.3L10.35 7.65C10.18 7.99 9.85 8.23 9.47 8.28L5.78 8.82L8.45 11.42C8.72 11.69 8.85 12.07 8.78 12.45L8.15 16.12L11.45 14.39C11.79 14.21 12.2 14.21 12.54 14.39L15.84 16.12L15.21 12.45C15.14 12.07 15.27 11.69 15.54 11.42L18.21 8.82L14.52 8.28C14.14 8.23 13.81 7.99 13.64 7.65L12 4.3Z"
        fill="#FFF3B0"
        fillOpacity="0.28"
      />
    </svg>
  );
};
