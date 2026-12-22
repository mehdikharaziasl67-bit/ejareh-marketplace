import React from 'react';

interface BrandLogoProps {
  inverted?: boolean;
  compact?: boolean;
  onClick?: () => void;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ inverted = false, compact = false, onClick }) => {
  const inner = (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span
        className={`inline-flex items-center justify-center rounded-xl transition-colors ${
          compact ? 'w-8 h-8' : 'w-9 h-9'
        } ${inverted ? 'bg-[#14B8A6] text-white' : 'bg-[#0F766E] dark:bg-[#14B8A6] text-white'}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <rect x="10.75" y="4.5" width="2.5" height="15" rx="1.25" fill="currentColor" />
          <path
            d="M6.5 9.5V14.5M17.5 7.5V16.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.45"
          />
        </svg>
      </span>
      <span
        className={`font-extrabold tracking-tight ${compact ? 'text-lg' : 'text-xl'} ${
          inverted ? 'text-white' : 'text-[#111827] dark:text-white'
        }`}
      >
        اجاره
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
        aria-label="صفحه اصلی اجاره"
      >
        {inner}
      </button>
    );
  }

  return inner;
};
