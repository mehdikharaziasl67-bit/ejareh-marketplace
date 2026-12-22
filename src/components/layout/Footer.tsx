import React from 'react';
import type { AppView } from '../../types/marketplace';
import { BrandLogo } from '../ui/BrandLogo';

interface FooterProps {
  onNavigate: (view: AppView) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="bg-[#111827] text-slate-300 border-t border-slate-800 pb-20 md:pb-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <BrandLogo inverted onClick={() => onNavigate('home')} />
            <p className="text-sm leading-relaxed text-slate-400">
              پلتفرم مدرن اجاره کالا، تجهیزات تخصصی، وسایل نقلیه و اقامتگاه در ایران. با شفافیت کامل
              در نمایش اجاره‌بها و ودیعه قابل بازگشت.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-4">دسترسی سریع</h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('search')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  مرور همه آگهی‌ها
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('wizard')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  ثبت کالای جدید برای اجاره
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('concepts')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  مقایسه کانسپت‌ها و سیستم طراحی
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  داشبورد کاربری
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-4">اعتماد و پشتیبانی</h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('safety')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  راهنمای اجاره ایمن
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('safety')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  نحوه احراز هویت کاربران
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('safety')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  نمونه قرارداد اجاره
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('safety')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  گزارش آگهی مشکوک
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-4">درباره این نسخه</h3>
            <p className="text-sm leading-relaxed text-slate-400">
              این برنامه یک نمونه اولیه تعاملی رابط کاربری است. فرآیندهای پرداخت بانکی، احراز هویت
              رسمی و ارسال پیام به سرور واقعی متصل نیستند.
            </p>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>© ۱۴۰۵ پلتفرم اجاره. تمامی حقوق محفوظ است.</span>
          <span>طراحی‌شده برای تجربه یکپارچه وب و موبایل</span>
        </div>
      </div>
    </footer>
  );
};
