import React, { useState } from 'react';
import { Bell, Menu, Monitor, Wifi } from 'lucide-react';
import type { AppView, UserRole } from '../../types/marketplace';
import { toPersianDigits } from '../../utils/format';
import { BrandLogo } from '../ui/BrandLogo';
import { MobileBottomNav } from '../layout/MobileBottomNav';
import { MobileMenuDrawer } from '../layout/MobileMenuDrawer';

interface MobilePrototypeFrameProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  role: UserRole;
  onToggleRole: (role: UserRole) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  unreadMessages: number;
  unreadNotifications: number;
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
  onExitPreview: () => void;
  children: React.ReactNode;
}

export const MobilePrototypeFrame: React.FC<MobilePrototypeFrameProps> = ({
  currentView,
  onNavigate,
  role,
  onToggleRole,
  darkMode,
  onToggleDarkMode,
  unreadMessages,
  unreadNotifications,
  favoriteCount,
  onOpenNotifications,
  onOpenFavorites,
  authUser,
  onSignIn,
  onSignOut,
  onExitPreview,
  children,
}) => {
  const [platform, setPlatform] = useState<'ios' | 'android'>('ios');
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-[calc(100vh-104px)] bg-slate-200/70 dark:bg-[#070B14] py-6 px-4 flex flex-col items-center gap-5">
      {/* Prototype Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] text-xs">
          <button
            type="button"
            onClick={() => setPlatform('ios')}
            className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
              platform === 'ios'
                ? 'bg-[#111827] dark:bg-[#14B8A6] text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            نمای iOS
          </button>
          <button
            type="button"
            onClick={() => setPlatform('android')}
            className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
              platform === 'android'
                ? 'bg-[#111827] dark:bg-[#14B8A6] text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            نمای Android
          </button>
        </div>

        <button
          type="button"
          onClick={onExitPreview}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] text-xs font-semibold hover:border-[#14B8A6] cursor-pointer"
        >
          <Monitor className="w-4 h-4" />
          <span>بازگشت به نمای دسکتاپ</span>
        </button>
      </div>

      {/* Smartphone Shell */}
      <div
        className={`w-full max-w-[400px] h-[780px] ${
          platform === 'ios' ? 'rounded-[46px]' : 'rounded-[32px]'
        } bg-[#111827] p-2.5 shadow-2xl shadow-slate-900/35 border border-slate-700/70 flex flex-col`}
      >
        <div
          className={`relative flex-1 w-full bg-[#F8FAFC] dark:bg-[#0B1120] ${
            platform === 'ios' ? 'rounded-[38px]' : 'rounded-[24px]'
          } overflow-hidden flex flex-col`}
        >
          {/* Phone Status Bar */}
          <div className="px-5 pt-2.5 pb-1.5 bg-white dark:bg-[#0B1120] flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
            <span className="tabular-nums">{toPersianDigits('14:26')}</span>
            {platform === 'ios' ? (
              <span className="w-20 h-4 rounded-full bg-[#111827] dark:bg-black" aria-hidden="true" />
            ) : (
              <span className="w-3 h-3 rounded-full bg-[#111827] dark:bg-black" aria-hidden="true" />
            )}
            <span className="inline-flex items-center gap-1">
              <Wifi className="w-3.5 h-3.5" />
              <span className="tabular-nums">{toPersianDigits('100')}٪</span>
            </span>
          </div>

          {/* Mobile App Header */}
          <div className="px-4 py-2.5 bg-white dark:bg-[#0B1120] border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                aria-label="باز کردن منو"
              >
                <Menu className="w-5 h-5" />
              </button>
              <BrandLogo compact onClick={() => onNavigate('home')} />
            </div>
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="اعلان‌ها"
            >
              <Bell className="w-5 h-5" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
              )}
            </button>
          </div>

          {/* Scrollable Screen Body */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden">{children}</div>

          {/* Fixed 5-item Bottom Navigation inside Frame */}
          <MobileBottomNav
            currentView={currentView}
            onNavigate={onNavigate}
            unreadMessages={unreadMessages}
            insideFrame
          />

          {/* Home Gesture Indicator */}
          <div className="bg-white dark:bg-[#0B1120] py-1.5 flex items-center justify-center shrink-0">
            {platform === 'ios' ? (
              <span className="w-28 h-1 rounded-full bg-slate-900/25 dark:bg-white/25" />
            ) : (
              <div className="flex items-center gap-10 text-slate-400 text-[10px]">
                <span className="w-2.5 h-2.5 border border-current rounded-[2px]" />
                <span className="w-2.5 h-2.5 border border-current rounded-full" />
                <span className="w-0 h-0 border-y-[5px] border-y-transparent border-r-[7px] border-r-current" />
              </div>
            )}
          </div>
          {/* Contained Mobile Hamburger Drawer */}
          <MobileMenuDrawer
            contained
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            currentView={currentView}
            onNavigate={onNavigate}
            role={role}
            onToggleRole={onToggleRole}
            darkMode={darkMode}
            onToggleDarkMode={onToggleDarkMode}
            unreadNotifications={unreadNotifications}
            unreadMessages={unreadMessages}
            favoriteCount={favoriteCount}
            onOpenNotifications={onOpenNotifications}
            onOpenFavorites={onOpenFavorites}
            authUser={authUser}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
          />
        </div>
      </div>
    </div>
  );
};
