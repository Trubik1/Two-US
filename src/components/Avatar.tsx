import React from 'react';

interface AvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  photoUrl,
  size = 'md',
  className = '',
}) => {
  const initial = name?.trim() ? name.trim().charAt(0).toUpperCase() : '?';

  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm font-semibold',
    lg: 'w-12 h-12 text-base font-semibold',
    xl: 'w-16 h-16 text-xl font-bold',
  }[size];

  return (
    <div className={`relative inline-flex flex-shrink-0 ${className}`}>
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={name}
          className={`${sizeClasses} rounded-full object-cover ring-1 ring-white/15 shadow-sm`}
        />
      ) : (
        <div
          className={`${sizeClasses} rounded-full bg-gradient-to-b from-neutral-700/80 to-neutral-800/90 border border-white/15 text-white flex items-center justify-center font-medium select-none shadow-sm`}
          aria-label={name}
        >
          {initial}
        </div>
      )}
    </div>
  );
};
