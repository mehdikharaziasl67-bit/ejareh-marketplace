import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { AppView } from '../../types/marketplace';
import { BrandLogo } from '../ui/BrandLogo';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  aboutText?: string;
  supportEmail?: string;
  supportPhone?: string;
  supportHours?: string;
}

export const Footer: React.FC<FooterProps> = ({
  onNavigate,
  aboutText,
  supportEmail,
  supportPhone,
  supportHours,
}) => {
  return (
    <footer className="bg-[#111827] text-slate-300 border-t border-slate-800 pb-20 md:pb-0">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <BrandLogo inverted onClick={() => onNavigate('home')} />
            <p className="text-sm leading-relaxed text-slate-400">
              {aboutText?.trim() ||
                'پلتفرم آنلاین اجاره کالا، تجهیزات تخصصی و املاک در ایران. بدون کارمزد از اجاره‌گیرنده، با شفافیت کامل در نمایش قیمت و ودیعه و ۵ لایه امنیت تحویل.'}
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
                  ثبت آگهی جدید
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('guides')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  راهنما و مقالات اجاره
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
            <h3 className="text-sm font-bold text-white mb-4">اعتماد و قوانین</h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('safety')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  مرکز اعتماد و گزارش تخلف
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('terms')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  قوانین و مقررات
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('privacy')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  حریم خصوصی
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('contact')}
                  className="hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  درباره ما و تماس با پشتیبانی
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white">ارتباط و پشتیبانی</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              ساعات پاسخگویی: {supportHours?.trim() || 'شنبه تا پنج‌شنبه، ۹ تا ۲۰'}
            </p>
            <p className="text-xs text-slate-300" dir="ltr">
              {supportEmail?.trim() || 'mehdi.kharazi.asl67@gmail.com'}
            </p>
            {supportPhone?.trim() && (
              <p className="text-xs text-slate-300 tabular-nums" dir="ltr">
                {supportPhone.trim()}
              </p>
            )}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-700 hover:border-[#2DD4BF] text-xs text-slate-200 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                <span>ثبت پیام پشتیبانی و همکاری</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>© ۱۴۰۵ پلتفرم اجاره. تمامی حقوق محفوظ است.</span>
          <span>پلتفرم واسط اجاره کالا و املاک · بدون کارمزد از اجاره‌گیرنده</span>
        </div>
      </div>
    </footer>
  );
};
