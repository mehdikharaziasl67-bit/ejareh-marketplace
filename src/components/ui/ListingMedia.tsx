import React, { useState } from 'react';
import { Car, Coffee, Music, Monitor, Tent, Camera, Home, Bike, Wrench, Laptop } from 'lucide-react';
import type { Listing } from '../../types/marketplace';

interface ListingMediaProps {
  src?: string;
  alt: string;
  artType?: Listing['artType'];
  className?: string;
  imgClassName?: string;
}

const ART_CONFIG: Record<
  NonNullable<Listing['artType']>,
  { bg: string; accent: string; label: string; Icon: React.FC<{ className?: string }> }
> = {
  vehicle: {
    bg: 'from-slate-800 via-slate-900 to-[#0F172A]',
    accent: 'text-teal-300',
    label: 'خودرو و حمل‌ونقل',
    Icon: Car,
  },
  speaker: {
    bg: 'from-[#111827] via-slate-800 to-teal-950',
    accent: 'text-teal-300',
    label: 'تجهیزات صدا و مراسم',
    Icon: Music,
  },
  tent: {
    bg: 'from-[#0F3D3E] via-slate-800 to-slate-900',
    accent: 'text-emerald-300',
    label: 'تجهیزات سفر و کمپینگ',
    Icon: Tent,
  },
  projector: {
    bg: 'from-slate-100 via-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900',
    accent: 'text-teal-700 dark:text-teal-300',
    label: 'تجهیزات ارائه و اداری',
    Icon: Monitor,
  },
  espresso: {
    bg: 'from-stone-200 via-slate-100 to-stone-300 dark:from-slate-800 dark:to-slate-900',
    accent: 'text-teal-800 dark:text-teal-300',
    label: 'لوازم خانگی و کافی‌شاپ',
    Icon: Coffee,
  },
  camera: {
    bg: 'from-slate-200 via-slate-100 to-slate-300 dark:from-slate-800 dark:to-slate-900',
    accent: 'text-teal-700 dark:text-teal-300',
    label: 'دوربین و عکاسی',
    Icon: Camera,
  },
  villa: {
    bg: 'from-teal-900 via-slate-800 to-slate-900',
    accent: 'text-teal-200',
    label: 'اقامتگاه و ویلا',
    Icon: Home,
  },
  bike: {
    bg: 'from-slate-800 via-slate-900 to-zinc-900',
    accent: 'text-teal-300',
    label: 'دوچرخه و ورزش',
    Icon: Bike,
  },
  drill: {
    bg: 'from-slate-200 via-slate-100 to-slate-300 dark:from-slate-800 dark:to-slate-900',
    accent: 'text-slate-700 dark:text-teal-300',
    label: 'ابزارآلات فنی',
    Icon: Wrench,
  },
  laptop: {
    bg: 'from-slate-200 via-zinc-100 to-slate-300 dark:from-slate-800 dark:to-slate-900',
    accent: 'text-slate-800 dark:text-teal-300',
    label: 'لپ‌تاپ و دیجیتال',
    Icon: Laptop,
  },
};

export const ListingMedia: React.FC<ListingMediaProps> = ({
  src,
  alt,
  artType = 'camera',
  className = '',
  imgClassName = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div
        style={{ aspectRatio: '100 / 80' }}
        className={`relative overflow-hidden aspect-[100/80] bg-slate-200 dark:bg-slate-800 ${className}`}
      >
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out ${imgClassName}`}
        />
      </div>
    );
  }

  const config = ART_CONFIG[artType] || ART_CONFIG.camera;
  const Icon = config.Icon;
  const isLight =
    artType === 'projector' || artType === 'espresso' || artType === 'camera' || artType === 'drill' || artType === 'laptop';

  return (
    <div
      style={{ aspectRatio: '100 / 80' }}
      className={`relative overflow-hidden aspect-[100/80] bg-gradient-to-br ${config.bg} flex flex-col items-center justify-center p-6 select-none ${className}`}
      role="img"
      aria-label={alt}
    >
      {/* Subtle architectural hairline grid */}
      <svg
        className={`absolute inset-0 w-full h-full ${isLight ? 'opacity-[0.07] text-slate-900 dark:text-white' : 'opacity-[0.08] text-white'}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id={`grid-${artType}`} width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="currentColor" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${artType})`} />
      </svg>

      <div className="relative z-10 flex flex-col items-center gap-3 text-center">
        <div
          className={`w-16 h-16 rounded-2xl flex items-center justify-center border ${
            isLight
              ? 'bg-white/80 dark:bg-slate-900/60 border-slate-300/70 dark:border-slate-700'
              : 'bg-white/10 border-white/15'
          }`}
        >
          <Icon className={`w-8 h-8 ${config.accent}`} />
        </div>
        <span
          className={`text-xs font-medium ${
            isLight ? 'text-slate-600 dark:text-slate-300' : 'text-slate-300'
          }`}
        >
          {config.label}
        </span>
      </div>
    </div>
  );
};
