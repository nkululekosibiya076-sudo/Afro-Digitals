import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-6 h-6',
  md: 'w-8 h-8',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', className = '' }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} shrink-0 ${className}`}
    >
      <rect width="512" height="512" rx="116" fill="#F1641E" />
      <circle cx="256" cy="256" r="154" fill="#FFFFFF" fillOpacity="0.14" />
      <path
        d="M256 112 L374 378 H314 L288 314 H224 L198 378 H138 L256 112 Z M242 268 H270 L256 232 Z"
        fill="#FFFFFF"
      />
      <circle cx="256" cy="364" r="17" fill="#FDEBD2" />
    </svg>
  );
};
