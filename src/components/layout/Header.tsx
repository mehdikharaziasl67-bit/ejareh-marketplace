import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Heart,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  User,
  MapPin,
} from 'lucide-react';
import type { AppView, DesignConcept, UserRole } from '../../types/marketplace';
import { toPersianDigits } from '../../utils/format';
import { BrandLogo } from '../ui/BrandLogo';
import { CityPickerDialog } from '../ui/CityPickerDialog';
import { readRecentCities, pushRecentCities } from '../../lib/recentCities';
import { ALL_CITIES_LABEL } from '../../lib/searchCity';
import { createPortal } from 'react-dom';
import { MobileMenuDrawer } from './MobileMenuDrawer';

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
  onOpenFavorites: () => void;
  authUser: {
    fullName: string;
    email: string;
    phone?: string;
    city?: string;
    avatarInitials?: string;
    verified?: boolean;
    isAdmin?: boolean;
  } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  /** Cities used for listings and search (empty = all cities). */
  selectedCities: string[];
  onCitiesChange: (cities: string[]) => void;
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
  onOpenFavorites,
  authUser,
  onSignIn,
  onSignOut,
  selectedCities,
  onCitiesChange,
}) => {
  const [cityDialogOpen, setCityDialogOpen] = useState(false);
  const [recentCities, setRecentCities] = useState<string[]>([]);
  const cityLabel =
    selectedCities.length === 0
      ? ALL_CITIES_LABEL
      : selectedCities.length === 1
      ? selectedCities[0]
      : `${selectedCities.length} شهر`;
  const isAdmin = Boolean(authUser?.isAdmin);

  const navItems: { id: AppView; label: string }[] = isAdmin
    ? [
        { id: 'admin', label: 'پنل مدیریت' },
        { id: 'home', label: 'خانه' },
        { id: 'search', label: 'آگهی‌ها' },
        { id: 'guides', label: 'راهنما و مقالات' },
        { id: 'safety', label: 'اعتماد و امنیت' },
      ]
    : [
        { id: 'home', label: 'خانه' },
        { id: 'search', label: 'آگهی‌ها' },
        { id: 'guides', label: 'راهنما و مقالات' },
        { id: 'safety', label: 'اعتماد و امنیت' },
        { id: 'contact', label: 'پشتیبانی' },
      ];

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showUtilityBar, setShowUtilityBar] = useState(true);
  const [showHeaderSearch, setShowHeaderSearch] = useState(false);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    setShowUtilityBar(true);
    if (currentView !== 'home') {
      setShowHeaderSearch(false);
    }
  }, [currentView]);

  useEffect(() => {
    document.documentElement.dataset.utilityBar = showUtilityBar ? 'visible' : 'hidden';
    window.dispatchEvent(new Event('ejareh:utility-bar'));
  }, [showUtilityBar]);

  useEffect(() => {
    return () => {
      delete document.documentElement.dataset.utilityBar;
    };
  }, []);

  useEffect(() => {
    lastScrollYRef.current = Math.max(0, window.scrollY);
    let ticking = false;

    const updateHeaderSearch = (currentY: number) => {
      if (currentView !== 'home') {
        setShowHeaderSearch(false);
        return;
      }
      const hero = document.getElementById('home-hero-section');
      if (hero) {
        setShowHeaderSearch(hero.getBoundingClientRect().bottom <= 64);
      } else {
        setShowHeaderSearch(currentY > 380);
      }
    };

    updateHeaderSearch(Math.max(0, window.scrollY));

    const handleScroll = () => {
      if (ticking) return;
      ticking = true;

      window.requestAnimationFrame(() => {
        const currentY = Math.max(0, window.scrollY);
        const delta = currentY - lastScrollYRef.current;

        updateHeaderSearch(currentY);

        if (currentY <= 48) {
          setShowUtilityBar(true);
          lastScrollYRef.current = currentY;
        } else if (delta > 6) {
          setShowUtilityBar(false);
          lastScrollYRef.current = currentY;
        } else if (delta < -6) {
          setShowUtilityBar(true);
          lastScrollYRef.current = currentY;
        }

        ticking = false;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [currentView]);

  const isForcedDark = concept === 'dark';

  return (
    <>
      {/* Main Top Bar: Always sticky at the top */}
      <header
        className={`sticky top-0 z-40 w-full border-b backdrop-blur-md transition-colors ${
          isForcedDark
            ? 'bg-[#0B1120]/95 border-[#1E293B] text-white'
            : 'bg-white/95 dark:bg-[#0B1120]/95 border-[#E2E8F0] dark:border-[#1E293B] text-[#111827] dark:text-white'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 lg:gap-8">
          {/* Zone 1: Mobile hamburger + Brand mark */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-expanded={mobileMenuOpen}
              aria-label="باز کردن منو"
              className={`md:hidden w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                isForcedDark
                  ? 'hover:bg-slate-800 text-slate-200'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Menu className="w-5 h-5" />
            </button>
            <BrandLogo inverted={isForcedDark} onClick={() => onNavigate('home')} />
          </div>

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
              onClick={() => {
                setRecentCities(readRecentCities());
                setCityDialogOpen(true);
              }}
              aria-label="انتخاب شهر"
              title="انتخاب شهر"
              className="inline-flex items-center gap-1.5 h-10 px-2.5 max-w-[8.5rem] sm:max-w-[11rem] rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-sm font-medium shrink-0 cursor-pointer hover:border-[#14B8A6]"
            >
              <MapPin className="w-4 h-4 shrink-0 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span className="truncate">{cityLabel}</span>
            </button>
            {cityDialogOpen &&
              createPortal(
                <CityPickerDialog
                  appliedCities={selectedCities}
                  recentCities={recentCities}
                  onClose={() => setCityDialogOpen(false)}
                  onApply={(cities) => {
                    setCityDialogOpen(false);
                    pushRecentCities(cities);
                    onCitiesChange(cities);
                  }}
                />,
                document.body
              )}
            {/* Compact search button that appears next to "+ ثبت آگهی" once scrolled past Home hero */}
            <button
              type="button"
              onClick={() => onNavigate('search')}
              aria-label="جستجو در آگهی‌ها"
              title="جستجو در آگهی‌ها"
              aria-hidden={!showHeaderSearch}
              tabIndex={showHeaderSearch ? 0 : -1}
              className={`inline-flex items-center justify-center rounded-xl border transition-all duration-200 ease-out shrink-0 cursor-pointer ${
                showHeaderSearch
                  ? 'w-10 h-10 opacity-100 scale-100 pointer-events-auto'
                  : 'w-0 h-10 opacity-0 scale-90 border-transparent overflow-hidden pointer-events-none -me-2'
              } ${
                isForcedDark
                  ? 'border-[#334155] bg-[#1E293B] text-slate-200 hover:border-[#14B8A6] hover:text-[#2DD4BF]'
                  : 'border-[#E2E8F0] dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] text-slate-700 dark:text-slate-200 hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-[#2DD4BF]'
              }`}
            >
              <Search className="w-4 h-4 shrink-0" />
            </button>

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

            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate(currentView === 'admin' ? 'home' : 'admin')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{currentView === 'admin' ? 'مشاهده سایت' : 'پنل مدیریت'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('wizard')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>ثبت آگهی</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Slim Workspace Utility Bar (Desktop & Tablet) — hides on scroll down, reappears on scroll up */}
      <div
        onFocusCapture={() => setShowUtilityBar(true)}
        aria-hidden={!showUtilityBar}
        className={`hidden md:block sticky top-16 z-30 border-b text-xs transition-[transform,opacity,background-color,border-color,color] duration-200 ease-out motion-reduce:transition-none will-change-transform ${
          showUtilityBar
            ? 'translate-y-0 opacity-100'
            : '-translate-y-full opacity-0 pointer-events-none'
        } ${
          isForcedDark
            ? 'bg-[#0F172A] border-[#1E293B] text-slate-300'
            : 'bg-[#F8FAFC] dark:bg-[#0F172A] border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-300'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-10 flex items-center justify-between gap-4">
          {isAdmin ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[#0F766E] dark:text-[#2DD4BF] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>نقش فعال: مدیر سایت (دسترسی کامل)</span>
              </span>
            </div>
          ) : (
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
          )}

          <div className="flex items-center gap-1 lg:gap-2">
            {!isAdmin && (
              <>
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
                  onClick={onOpenFavorites}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>نشان‌شده‌ها</span>
                  <span className="tabular-nums opacity-75">({toPersianDigits(favoriteCount)})</span>
                </button>
              </>
            )}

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
                  onClick={() => onNavigate(isAdmin ? 'admin' : 'dashboard')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer font-semibold ${
                    isAdmin
                      ? currentView === 'admin'
                        ? 'bg-[#0F766E] text-white'
                        : 'text-[#0F766E] dark:text-[#2DD4BF] hover:bg-teal-50 dark:hover:bg-teal-950/40'
                      : 'hover:bg-slate-200/60 dark:hover:bg-slate-800 font-medium'
                  }`}
                  title={authUser.email || authUser.phone}
                >
                  {isAdmin ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <User className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  )}
                  <span className="max-w-[180px] truncate">
                    {isAdmin ? `مدیر: ${authUser.fullName}` : authUser.fullName}
                  </span>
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

      {/* Mobile Slide-In Hamburger Menu Drawer */}
      <MobileMenuDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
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
    </>
  );
};
