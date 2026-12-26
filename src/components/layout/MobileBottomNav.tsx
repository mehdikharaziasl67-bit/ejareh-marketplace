import React from 'react';
import { BookOpen, Home, MessageSquare, PlusCircle, Search, ShieldCheck, User } from 'lucide-react';
import type { AppView } from '../../types/marketplace';
import { toPersianDigits } from '../../utils/format';

interface MobileBottomNavProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  unreadMessages: number;
  insideFrame?: boolean;
  isAdmin?: boolean;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  onNavigate,
  unreadMessages,
  insideFrame = false,
  isAdmin = false,
}) => {
  const items: { id: AppView; label: string; Icon: React.FC<{ className?: string }> }[] = isAdmin
    ? [
        { id: 'admin', label: 'پنل مدیریت', Icon: ShieldCheck },
        { id: 'home', label: 'خانه', Icon: Home },
        { id: 'search', label: 'آگهی‌ها', Icon: Search },
        { id: 'guides', label: 'راهنما', Icon: BookOpen },
        { id: 'safety', label: 'امنیت', Icon: ShieldCheck },
      ]
    : [
        { id: 'home', label: 'خانه', Icon: Home },
        { id: 'search', label: 'جستجو', Icon: Search },
        { id: 'wizard', label: 'ثبت آگهی', Icon: PlusCircle },
        { id: 'messages', label: 'گفتگوها', Icon: MessageSquare },
        { id: 'dashboard', label: 'حساب کاربری', Icon: User },
      ];

  return (
    <nav
      aria-label="ناوبری موبایل"
      className={`${
        insideFrame ? 'sticky bottom-0 mt-auto' : 'fixed bottom-0 inset-x-0 md:hidden'
      } z-40 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#1E293B] pb-safe`}
    >
      <div className="grid grid-cols-5 h-16 items-center px-1">
        {items.map(({ id, label, Icon }) => {
          const active = currentView === id || (id === 'search' && currentView === 'detail');
          const isPrimary = id === 'wizard';
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors cursor-pointer ${
                active
                  ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span className="relative">
                <Icon className={`w-5 h-5 ${isPrimary ? 'text-[#0F766E] dark:text-[#14B8A6]' : ''}`} />
                {id === 'messages' && unreadMessages > 0 && (
                  <span className="absolute -top-1.5 -left-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {toPersianDigits(unreadMessages)}
                  </span>
                )}
              </span>
              <span className={`text-[10px] whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
