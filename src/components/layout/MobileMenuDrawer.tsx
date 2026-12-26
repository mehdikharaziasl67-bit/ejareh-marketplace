import React, { useEffect } from 'react';
import {
  Bell,
  BookOpen,
  ChevronLeft,
  Headphones,
  Heart,
  Home,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import type { AppView, UserRole } from '../../types/marketplace';
import { toPersianDigits } from '../../utils/format';
import { BrandLogo } from '../ui/BrandLogo';

export interface MobileMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  role: UserRole;
  onToggleRole: (role: UserRole) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  unreadNotifications: number;
  unreadMessages: number;
  favoriteCount: number;
  onOpenNotifications: () => void;
  onOpenFavorites: () => void;
  authUser: {
    fullName: string;
    email?: string;
    phone?: string;
    city?: string;
    avatarInitials?: string;
    verified?: boolean;
    isAdmin?: boolean;
  } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  contained?: boolean;
}

function getCleanInitials(name: string, fallback?: string): string {
  if (fallback && !/\d|[۰-۹]/.test(fallback)) return fallback;
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p && !/^\d+$/.test(p) && !/^[۰-۹]+$/.test(p));
  if (parts.length === 0) return 'کا';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

export const MobileMenuDrawer: React.FC<MobileMenuDrawerProps> = ({
  open,
  onClose,
  currentView,
  onNavigate,
  role,
  onToggleRole,
  darkMode,
  onToggleDarkMode,
  unreadNotifications,
  unreadMessages,
  favoriteCount,
  onOpenNotifications,
  onOpenFavorites,
  authUser,
  onSignIn,
  onSignOut,
  contained = false,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    const prevOverflow = document.body.style.overflow;
    if (!contained) {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (!contained) {
        document.body.style.overflow = prevOverflow;
      }
    };
  }, [open, onClose, contained]);

  if (!open) return null;

  const isAdmin = Boolean(authUser?.isAdmin);

  const navItems: {
    id: AppView;
    label: string;
    Icon: React.FC<{ className?: string }>;
  }[] = isAdmin
    ? [
        { id: 'admin', label: 'پنل مدیریت جامع', Icon: ShieldCheck },
        { id: 'home', label: 'خانه', Icon: Home },
        { id: 'search', label: 'آگهی‌ها', Icon: Search },
        { id: 'guides', label: 'راهنما و مقالات', Icon: BookOpen },
        { id: 'safety', label: 'اعتماد و امنیت', Icon: ShieldCheck },
      ]
    : [
        { id: 'home', label: 'خانه', Icon: Home },
        { id: 'search', label: 'آگهی‌ها', Icon: Search },
        { id: 'guides', label: 'راهنما و مقالات', Icon: BookOpen },
        { id: 'safety', label: 'اعتماد و امنیت', Icon: ShieldCheck },
        { id: 'contact', label: 'پشتیبانی', Icon: Headphones },
      ];

  const handleNav = (view: AppView) => {
    onClose();
    onNavigate(view);
  };

  return (
    <div
      className={`${
        contained ? 'absolute inset-0 rounded-[inherit]' : 'fixed inset-0 md:hidden'
      } z-50 flex justify-start`}
      role="dialog"
      aria-modal="true"
      aria-label="منوی اصلی موبایل"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Slide-in RTL Panel (Right edge in RTL) */}
      <div className="relative z-10 w-[84%] max-w-[320px] h-full bg-white dark:bg-[#0B1120] border-l border-[#E2E8F0] dark:border-[#1E293B] shadow-2xl flex flex-col overflow-hidden text-[#111827] dark:text-white">
        {/* Drawer Header */}
        <div className="px-4 h-16 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <BrandLogo
            compact
            inverted={darkMode}
            onClick={() => handleNav('home')}
          />
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="بستن منو"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* Account Summary / Login */}
          {authUser ? (
            <button
              type="button"
              onClick={() => handleNav(isAdmin ? 'admin' : 'dashboard')}
              className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-3 text-right hover:border-[#14B8A6] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-[#0F766E] dark:bg-[#14B8A6] text-white font-bold text-sm flex items-center justify-center shrink-0">
                {isAdmin ? <ShieldCheck className="w-5 h-5" /> : getCleanInitials(authUser.fullName, authUser.avatarInitials)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm truncate">
                  {isAdmin ? `مدیر سایت: ${authUser.fullName}` : authUser.fullName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                  {isAdmin
                    ? 'دسترسی کامل مدیریت سایت'
                    : authUser.phone
                    ? toPersianDigits(authUser.phone)
                    : authUser.email || authUser.city || 'حساب کاربری فعال'}
                </div>
              </div>
              <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ) : (
            <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-900/60 space-y-3">
              <div className="text-xs font-semibold text-teal-900 dark:text-teal-200 leading-relaxed">
                برای ثبت آگهی، گفتگو و پیگیری درخواست‌ها وارد حساب شوید.
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="w-full h-10 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>ورود یا ثبت‌نام</span>
              </button>
            </div>
          )}

          {/* Active Role Toggle (hidden for admin — admin operates strictly as Site Manager) */}
          {!isAdmin && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">
                نقش فعال
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] text-xs">
                <button
                  type="button"
                  onClick={() => onToggleRole('renter')}
                  className={`h-9 rounded-lg font-semibold transition-colors cursor-pointer ${
                    role === 'renter'
                      ? 'bg-white dark:bg-slate-800 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  اجاره‌کننده
                </button>
                <button
                  type="button"
                  onClick={() => onToggleRole('owner')}
                  className={`h-9 rounded-lg font-semibold transition-colors cursor-pointer ${
                    role === 'owner'
                      ? 'bg-white dark:bg-slate-800 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  صاحب کالا
                </button>
              </div>
            </div>
          )}

          {/* Primary Navigation */}
          <nav aria-label="بخش‌های اصلی" className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 pb-1">
              دسترسی سریع
            </div>
            {navItems.map(({ id, label, Icon }) => {
              const active =
                currentView === id || (id === 'search' && currentView === 'detail');
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNav(id)}
                  className={`w-full px-3 h-11 rounded-xl flex items-center justify-between text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#2DD4BF] font-bold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-medium'
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span>{label}</span>
                  </span>
                  <ChevronLeft className="w-4 h-4 opacity-40 shrink-0" />
                </button>
              );
            })}
          </nav>

          {/* Personal Activity Links */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
            {!isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('messages')}
                  className="w-full px-3 h-11 rounded-xl flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-3">
                    <MessageSquare className="w-[18px] h-[18px] shrink-0 text-slate-500" />
                    <span>گفتگوها</span>
                  </span>
                  {unreadMessages > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#0F766E] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                      {toPersianDigits(unreadMessages)}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFavorites();
                  }}
                  className="w-full px-3 h-11 rounded-xl flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-3">
                    <Heart className="w-[18px] h-[18px] shrink-0 text-slate-500" />
                    <span>نشان‌شده‌ها</span>
                  </span>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    {toPersianDigits(favoriteCount)}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNotifications();
              }}
              className="w-full px-3 h-11 rounded-xl flex items-center justify-between text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-3">
                <Bell className="w-[18px] h-[18px] shrink-0 text-slate-500" />
                <span>اعلان‌ها</span>
              </span>
              {unreadNotifications > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                  {toPersianDigits(unreadNotifications)}
                </span>
              )}
            </button>
          </div>

          {/* Primary Action */}
          {!isAdmin && (
            <button
              type="button"
              onClick={() => handleNav('wizard')}
              className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت آگهی جدید</span>
            </button>
          )}
        </div>

        {/* Footer Settings */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-2 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-full px-3 h-10 rounded-xl flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-500" />
              )}
              <span>{darkMode ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}</span>
            </span>
            <span className="text-[11px] text-slate-500">
              {darkMode ? 'تاریک' : 'روشن'}
            </span>
          </button>

          {authUser && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="w-full px-3 h-10 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>خروج از حساب کاربری</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
