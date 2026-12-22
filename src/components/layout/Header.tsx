import React from 'react';
import {
  Bell,
  Heart,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';
import type { AppView, DesignConcept, UserRole } from '../../types/marketplace';
import { toPersianDigits } from '../../utils/format';
import { BrandLogo } from '../ui/BrandLogo';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  concept: DesignConcept;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  role: UserRole;
  onToggleRole: (role: UserRole) => void;
  unreadNotifications: number;
  unreadMessages: number;
  favoriteCount: number;
  mobilePreview: boolean;
  onToggleMobilePreview: () => void;
  onOpenNotifications: () => void;
  authUser: { fullName: string; email: string } | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onNavigate,
  concept,
  darkMode,
  onToggleDarkMode,
  role,
  onToggleRole,
  unreadNotifications,
  unreadMessages,
  favoriteCount,
  mobilePreview,
  onToggleMobilePreview,
  onOpenNotifications,
  authUser,
  onSignIn,
  onSignOut,
}) => {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'home', label: 'خانه' },
    { id: 'search', label: 'آگهی‌ها' },
    { id: 'concepts', label: 'مقایسه طرح‌ها' },
    { id: 'safety', label: 'اعتماد و امنیت' },
    { id: 'dashboard', label: 'حساب من' },
  ];

  const isForcedDark = concept === 'dark';

  return (
    <div className="w-full">
      {/* Main Top Bar: Strict 3-zone contract */}
      <header
        className={`sticky top-0 z-40 w-full border-b backdrop-blur-md transition-colors ${
          isForcedDark
            ? 'bg-[#0B1120]/95 border-[#1E293B] text-white'
            : 'bg-white/95 dark:bg-[#0B1120]/95 border-[#E2E8F0] dark:border-[#1E293B] text-[#111827] dark:text-white'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Brand mark */}
          <BrandLogo inverted={isForcedDark} onClick={() => onNavigate('home')} />

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium"
            aria-label="منوی اصلی"
          >
            {navItems.map((item) => {
              const active = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? isForcedDark
                        ? 'text-[#2DD4BF] font-semibold'
                        : 'text-[#0F766E] dark:text-[#2DD4BF] font-semibold'
                      : isForcedDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#111827] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#14B8A6] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              className="md:hidden relative w-10 h-10 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="اعلان‌ها"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('wizard')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>ثبت آگهی</span>
            </button>
          </div>
        </div>
      </header>

      {/* Slim Workspace Utility Bar (Desktop & Tablet) — keeps header clean while exposing role, theme, chat, favorites, and mobile prototype toggle */}
      <div
        className={`hidden md:block border-b text-xs transition-colors ${
          isForcedDark
            ? 'bg-[#0F172A] border-[#1E293B] text-slate-300'
            : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-300'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-slate-500 dark:text-slate-400">نقش فعال:</span>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => onToggleRole('renter')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  role === 'renter'
                    ? 'bg-white dark:bg-slate-700 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                اجاره‌کننده
              </button>
              <button
                type="button"
                onClick={() => onToggleRole('owner')}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  role === 'owner'
                    ? 'bg-white dark:bg-slate-700 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                صاحب کالا
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 lg:gap-2">
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>گفتگوها</span>
              {unreadMessages > 0 && (
                <span className="text-[#0F766E] dark:text-[#2DD4BF] font-bold tabular-nums">
                  ({toPersianDigits(unreadMessages)})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5" />
              <span>نشان‌شده‌ها</span>
              <span className="tabular-nums opacity-75">({toPersianDigits(favoriteCount)})</span>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>اعلان‌ها</span>
              {unreadNotifications > 0 && (
                <span className="text-rose-600 dark:text-rose-400 font-bold tabular-nums">
                  ({toPersianDigits(unreadNotifications)})
                </span>
              )}
            </button>

            <span className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={onToggleMobilePreview}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                mobilePreview
                  ? 'bg-[#0F766E] text-white'
                  : 'hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{mobilePreview ? 'بازگشت به وب' : 'پیش‌نمایش اپ موبایل'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              aria-label="تغییر حالت روشن و تاریک"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'روشن' : 'تاریک'}</span>
            </button>

            {authUser ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer font-medium"
                  title={authUser.email}
                >
                  <User className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span className="max-w-[110px] truncate">{authUser.fullName}</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-slate-200/60 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  aria-label="خروج از حساب"
                  title="خروج از حساب"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[#0F766E] dark:text-[#2DD4BF] font-semibold hover:bg-teal-50 dark:hover:bg-teal-950/40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>ورود</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
