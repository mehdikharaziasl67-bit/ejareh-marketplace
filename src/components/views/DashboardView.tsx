import React, { useState } from 'react';
import {
  Bell,
  Heart,
  Package,
  Plus,
  Settings,
  ShieldAlert,
  Star,
} from 'lucide-react';
import type {
  DesignConcept,
  Listing,
  NotificationItem,
  OwnerProfile,
  RentalRequest,
  UserRole,
} from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';
import { ListingCard } from '../ui/ListingCard';

interface DashboardViewProps {
  role: UserRole;
  onToggleRole: (role: UserRole) => void;
  listings: Listing[];
  owners: Record<string, OwnerProfile>;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onSelectListing: (id: string) => void;
  requests: RentalRequest[];
  onUpdateRequestStatus: (id: string, status: RentalRequest['status']) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onOpenWizard: () => void;
  onOpenSafety: () => void;
  onOpenMessages: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  concept: DesignConcept;
  compactMobile?: boolean;
  authUser?: { id?: string; fullName: string; email: string } | null;
}

type DashTab =
  | 'overview'
  | 'listings'
  | 'requests'
  | 'history'
  | 'favorites'
  | 'notifications'
  | 'settings';

export const DashboardView: React.FC<DashboardViewProps> = ({
  role,
  onToggleRole,
  listings,
  owners,
  favorites,
  onToggleFavorite,
  onSelectListing,
  requests,
  onUpdateRequestStatus,
  notifications,
  onMarkAllRead,
  onOpenWizard,
  onOpenSafety,
  onOpenMessages,
  darkMode,
  onToggleDarkMode,
  concept,
  compactMobile = false,
  authUser = null,
}) => {
  const [tab, setTab] = useState<DashTab>('overview');
  const [profileName, setProfileName] = useState(authUser?.fullName || 'کاربر نمونه اجاره');
  const [profileCity, setProfileCity] = useState('تهران');
  const [savedSettings, setSavedSettings] = useState(false);

  const favoriteListings = listings.filter((l) => favorites.includes(l.id));
  const roleRequests = requests.filter((r) => r.roleView === role);
  const myListings = listings.filter((l) =>
    authUser?.id
      ? l.ownerId === authUser.id
      : l.ownerId === 'owner-1' || l.ownerId === '1' || l.id.startsWith('lst-user-')
  );

  const tabs: { id: DashTab; label: string }[] = [
    { id: 'overview', label: 'خلاصه' },
    { id: 'listings', label: 'آگهی‌های من' },
    { id: 'requests', label: role === 'owner' ? 'درخواست‌های دریافتی' : 'درخواست‌های ارسالی' },
    { id: 'history', label: 'اجاره‌های جاری و تاریخچه' },
    { id: 'favorites', label: 'نشان‌شده‌ها' },
    { id: 'notifications', label: 'اعلان‌ها' },
    { id: 'settings', label: 'پروفایل و تنظیمات' },
  ];

  return (
    <div className={`max-w-7xl mx-auto ${compactMobile ? 'px-4 py-4 pb-20' : 'px-4 sm:px-6 lg:px-8 py-8 pb-16'} space-y-6`}>
      {/* Top Profile & Role Switch Banner */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#111827] dark:bg-[#14B8A6] text-white font-bold text-lg flex items-center justify-center shrink-0">
            کا
          </div>
          <div>
            <h1 className="text-lg font-extrabold">{profileName}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{profileCity}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                <ShieldAlert className="w-3.5 h-3.5" />
                احراز هویت تکمیل نشده (پیش‌نمایش)
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
            <button
              type="button"
              onClick={() => onToggleRole('renter')}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                role === 'renter'
                  ? 'bg-white dark:bg-slate-700 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              اجاره‌کننده
            </button>
            <button
              type="button"
              onClick={() => onToggleRole('owner')}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                role === 'owner'
                  ? 'bg-white dark:bg-slate-700 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              صاحب کالا
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenWizard}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ثبت آگهی</span>
          </button>
        </div>
      </div>

      {/* Horizontal Tab Bar */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 border-b border-[#E2E8F0] dark:border-[#1E293B]">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              tab === item.id
                ? 'border-[#14B8A6] text-[#0F766E] dark:text-[#2DD4BF]'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className={`grid grid-cols-2 ${compactMobile ? '' : 'lg:grid-cols-4'} gap-4`}>
            {[
              { label: role === 'owner' ? 'آگهی‌های فعال من' : 'نشان‌شده‌ها', value: role === 'owner' ? myListings.length : favorites.length, icon: Package },
              { label: role === 'owner' ? 'درخواست‌های دریافتی' : 'درخواست‌های فعال', value: roleRequests.length, icon: Bell },
              { label: 'میانگین امتیاز', value: '۴٫۸', icon: Star },
              { label: 'کالاهای نشان‌شده', value: favorites.length, icon: Heart },
            ].map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 flex items-start justify-between gap-2"
              >
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
                  <div className="text-2xl font-extrabold mt-2 tabular-nums">
                    {typeof value === 'number' ? toPersianDigits(value) : value}
                  </div>
                </div>
                <Icon className="w-5 h-5 text-[#14B8A6]" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-sm">
                  {role === 'owner' ? 'آخرین درخواست‌های دریافتی' : 'آخرین درخواست‌های اجاره شما'}
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('requests')}
                  className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
                >
                  مشاهده همه
                </button>
              </div>
              {roleRequests.length === 0 ? (
                <p className="text-xs text-slate-500">درخواستی در این بخش ثبت نشده است.</p>
              ) : (
                <div className="space-y-3">
                  {roleRequests.slice(0, 3).map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{req.listingTitle}</div>
                        <div className="text-slate-500 mt-1 tabular-nums">
                          {req.startDateLabel} تا {req.endDateLabel} · {req.counterpartyName}
                        </div>
                      </div>
                      <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] shrink-0">
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4">
              <h2 className="font-bold text-sm">اقدامات سریع</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <button
                  type="button"
                  onClick={onOpenSafety}
                  className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] text-right hover:border-[#14B8A6] transition-colors cursor-pointer"
                >
                  <div className="font-bold">تکمیل احراز هویت</div>
                  <div className="text-slate-500 mt-1">آشنایی با مراحل تأیید کاربر</div>
                </button>
                <button
                  type="button"
                  onClick={onOpenMessages}
                  className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] text-right hover:border-[#14B8A6] transition-colors cursor-pointer"
                >
                  <div className="font-bold">مدیریت گفتگوها</div>
                  <div className="text-slate-500 mt-1">پاسخ سریع به پیام‌های کاربران</div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MY LISTINGS TAB */}
      {tab === 'listings' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">آگهی‌های ثبت‌شده ({toPersianDigits(myListings.length)})</h2>
            <button
              type="button"
              onClick={onOpenWizard}
              className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
            >
              + افزودن آگهی جدید
            </button>
          </div>
          <div className={`grid grid-cols-1 ${compactMobile ? '' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-5`}>
            {myListings.map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                owner={owners[item.ownerId]}
                isFavorite={favorites.includes(item.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectListing}
                layout={compactMobile ? 'mobile-horizontal' : 'grid'}
                concept={concept}
              />
            ))}
          </div>
        </div>
      )}

      {/* REQUESTS TAB */}
      {(tab === 'requests' || tab === 'history') && (
        <div className="space-y-4">
          {roleRequests.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-10 text-center text-sm text-slate-500">
              موردی برای نمایش در این بخش وجود ندارد.
            </div>
          ) : (
            roleRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {req.startDateLabel} تا {req.endDateLabel} ({toPersianDigits(req.days)} روز) · طرف مقابل: {req.counterpartyName}
                  </div>
                  <h3 className="font-bold text-sm sm:text-base">{req.listingTitle}</h3>
                  <div className="flex flex-wrap gap-4 text-xs pt-1 tabular-nums">
                    <span>
                      اجاره‌بها: <strong>{formatToman(req.rentalFee)}</strong>
                    </span>
                    <span>
                      ودیعه: <strong>{formatToman(req.deposit)}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF] ml-2">
                    {req.status}
                  </span>
                  {role === 'owner' && req.status === 'در انتظار تایید' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onUpdateRequestStatus(req.id, 'تایید شده')}
                        className="px-3.5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                      >
                        تایید آزمایشی
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateRequestStatus(req.id, 'لغو شده')}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        رد درخواست
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* FAVORITES TAB */}
      {tab === 'favorites' && (
        favoriteListings.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-10 text-center text-sm text-slate-500">
            هنوز کالایی را نشان نکرده‌اید.
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${compactMobile ? '' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-5`}>
            {favoriteListings.map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                owner={owners[item.ownerId]}
                isFavorite
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectListing}
                layout={compactMobile ? 'mobile-horizontal' : 'grid'}
                concept={concept}
              />
            ))}
          </div>
        )
      )}

      {/* NOTIFICATIONS TAB */}
      {tab === 'notifications' && (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          <div className="p-4 flex items-center justify-between">
            <span className="font-bold text-sm">اعلان‌ها</span>
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
            >
              علامت‌گذاری همه به عنوان خوانده‌شده
            </button>
          </div>
          {notifications.map((nt) => (
            <div key={nt.id} className={`p-4 space-y-1 ${nt.read ? 'opacity-70' : 'bg-teal-50/30 dark:bg-teal-950/20'}`}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <strong className="font-semibold">{nt.title}</strong>
                <span className="text-[11px] text-slate-500 shrink-0">{nt.timeAgo}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{nt.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* SETTINGS TAB */}
      {tab === 'settings' && (
        <div className="max-w-2xl rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-5 text-sm">
          <div className="flex items-center gap-2 font-bold">
            <Settings className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>تنظیمات حساب و نمایش</span>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">نام نمایشی</span>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">شهر پیش‌فرض</span>
            <input
              type="text"
              value={profileCity}
              onChange={(e) => setProfileCity(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            />
          </label>
          <label className="flex items-center justify-between py-2 cursor-pointer">
            <span>حالت تاریک (Dark Mode)</span>
            <input
              type="checkbox"
              checked={darkMode}
              onChange={onToggleDarkMode}
              className="w-4 h-4 accent-[#14B8A6]"
            />
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSavedSettings(true);
                setTimeout(() => setSavedSettings(false), 2000);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
            >
              ذخیره تغییرات
            </button>
            {savedSettings && (
              <span className="text-xs font-medium text-emerald-600">تغییرات در همین نشست ذخیره شد.</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
