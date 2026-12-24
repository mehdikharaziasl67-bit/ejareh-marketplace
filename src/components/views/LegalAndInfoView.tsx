import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MessageSquare,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { apiSubmitSafetyReport } from '../../lib/api';
import type { SiteCmsSettings, SiteRule } from '../../types/marketplace';

interface LegalAndInfoViewProps {
  mode: 'terms' | 'privacy' | 'contact';
  rules?: SiteRule[];
  settings?: SiteCmsSettings;
  onNavigateTab: (view: 'terms' | 'privacy' | 'contact' | 'safety') => void;
}

export const LegalAndInfoView: React.FC<LegalAndInfoViewProps> = ({
  mode,
  rules,
  settings,
  onNavigateTab,
}) => {
  const termRules = (rules ?? [])
    .filter((r) => r.section === 'terms' && r.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const privacyRules = (rules ?? [])
    .filter((r) => r.section === 'privacy' && r.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const hasRulesLoaded = rules !== undefined;
  const [name, setName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSent(false);
    if (message.trim().length < 8) {
      setErr('لطفاً پیام خود را کامل‌تر بنویسید (حداقل ۸ حرف).');
      return;
    }
    setSending(true);
    try {
      const composed = [
        name.trim() ? `نام: ${name.trim()}` : '',
        contactInfo.trim() ? `راه تماس: ${contactInfo.trim()}` : '',
        message.trim(),
      ]
        .filter(Boolean)
        .join(' | ');
      await apiSubmitSafetyReport({
        reportType: 'dispute',
        targetRef: 'پیام تماس با پشتیبانی',
        description: composed,
      });
      setSent(true);
      setName('');
      setContactInfo('');
      setMessage('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'ارسال پیام انجام نشد.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-20 space-y-8">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 border-b border-[#E2E8F0] dark:border-[#1E293B] overflow-x-auto no-scrollbar">
        {[
          { id: 'terms' as const, label: 'قوانین و مقررات' },
          { id: 'privacy' as const, label: 'حریم خصوصی' },
          { id: 'contact' as const, label: 'درباره ما و تماس با پشتیبانی' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigateTab(item.id)}
            className={`px-4 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
              mode === item.id
                ? 'border-[#14B8A6] text-[#0F766E] dark:text-[#2DD4BF]'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {mode === 'terms' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
              <Scale className="w-4 h-4" />
              <span>قوانین و مقررات استفاده از پلتفرم اجاره</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">شرایط شفاف برای مالکین و اجاره‌گیرندگان</h1>
            <p className="text-xs text-slate-500">آخرین بروزرسانی: دی ۱۴۰۵</p>
          </div>

          <div className="space-y-4 text-sm leading-8 text-slate-600 dark:text-slate-300">
            {hasRulesLoaded ? (
              termRules.length === 0 ? (
                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 text-center text-xs text-slate-500">
                  در حال حاضر قانونی در این بخش فعال نیست.
                </section>
              ) : (
                termRules.map((rule) => (
                  <section
                    key={rule.id}
                    className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2"
                  >
                    <h2 className="font-bold text-base text-[#111827] dark:text-white">
                      {rule.title}
                    </h2>
                    <p className="whitespace-pre-line">{rule.body}</p>
                  </section>
                ))
              )
            ) : (
              <>
                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2">
                  <h2 className="font-bold text-base text-[#111827] dark:text-white">
                    ۱. جایگاه حقوقی پلتفرم (واسط ثبت آگهی)
                  </h2>
                  <p>
                    «اجاره» یک پلتفرم معرفی و ثبت آگهی اجاره کالا، تجهیزات و املاک است و طرف هیچ‌یک از
                    قراردادهای اجاره محسوب نمی‌شود. مالکیت، سلامت فنی، اصالت کالا، دریافت و بازگرداندن
                    ودیعه و تسویه اجاره‌بها مستقیماً میان اجاره‌دهنده و اجاره‌گیرنده انجام می‌شود.
                  </p>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2">
                  <h2 className="font-bold text-base text-[#111827] dark:text-white">
                    ۲. مدل مالی و تعرفه ثبت آگهی (کارمزد ۰٪ از اجاره)
                  </h2>
                  <p>
                    درآمد پلتفرم صرفاً از هزینه ثابت ثبت آگهی، خدمات ارتقا (نردبان، نشان فوری، تمدید) و
                    بسته‌های ویژه فروشگاه‌ها و املاک تأمین می‌شود. هیچ کارمزد یا درصدی از مبلغ اجاره یا
                    ودیعه توسط سایت دریافت نمی‌گردد.
                  </p>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2">
                  <h2 className="font-bold text-base text-[#111827] dark:text-white">
                    ۳. نحوه قیمت‌گذاری املاک
                  </h2>
                  <p>
                    در دسته‌بندی املاک، اقامتگاه‌های کوتاه‌مدت (سوئیت، اتاق و ویلا) با نرخ روزانه و املاک
                    بلندمدت (خانه، آپارتمان، زمین، مغازه و...) با نرخ ماهانه نمایش داده می‌شوند. در
                    بازه‌های بیشتر از ۱۲ ماه، محاسبه اجاره‌بها به‌صورت خودکار بر مبنای نرخ سالانه انجام
                    می‌گیرد.
                  </p>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2">
                  <h2 className="font-bold text-base text-[#111827] dark:text-white">
                    ۴. مسئولیت نگهداری، ضمانت و استفاده از ابزارهای ۵ لایه امنیت
                  </h2>
                  <p>
                    پلتفرم ابزارهای کمکی شامل احراز هویت اختیاری، رسید دیجیتال با کد قرارداد، ثبت عکس
                    وضعیت قبل و بعد از تحویل، یادآوری بازگشت، درخواست تمدید، امتیازدهی دوطرفه و لیست
                    سیاه را فراهم کرده است. با این حال توصیه می‌شود در اجاره کالاهای باارزش، علاوه بر
                    تکمیل صورت‌جلسه تصویری داخل سایت، ضمانت قانونی متناسب (چک صیادی/سفته/مدرک معتبر)
                    مستقیماً میان طرفین اخذ شود.
                  </p>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2">
                  <h2 className="font-bold text-base text-[#111827] dark:text-white">
                    ۵. آگهی‌های غیرمجاز و مسدودیت حساب
                  </h2>
                  <p>
                    ثبت هرگونه کالای غیرقانونی، آگهی جعلی، قیمت‌گذاری گمراه‌کننده یا سوءاستفاده از
                    اطلاعات کاربران ممنوع است و منجر به حذف آگهی و درج شماره تماس یا کد ملی متخلف در
                    لیست سیاه سیستم خواهد شد.
                  </p>
                </section>
              </>
            )}
          </div>
        </div>
      )}

      {mode === 'privacy' && (
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
              <Lock className="w-4 h-4" />
              <span>سیاست حفظ حریم خصوصی</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">حفاظت از داده‌های شما اولویت ماست</h1>
          </div>

          <div className="space-y-4 text-sm leading-8 text-slate-600 dark:text-slate-300">
            {hasRulesLoaded ? (
              privacyRules.length === 0 ? (
                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 text-center text-xs text-slate-500">
                  در حال حاضر بندی در بخش حریم خصوصی فعال نیست.
                </section>
              ) : (
                privacyRules.map((rule) => (
                  <section
                    key={rule.id}
                    className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2"
                  >
                    <h2 className="font-bold text-base text-[#111827] dark:text-white">
                      {rule.title}
                    </h2>
                    <p className="whitespace-pre-line">{rule.body}</p>
                  </section>
                ))
              )
            ) : (
              <>
                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2">
                  <h2 className="font-bold text-base text-[#111827] dark:text-white">
                    چه اطلاعاتی ذخیره می‌شود؟
                  </h2>
                  <p>
                    اطلاعات پایه حساب (نام، شهر، شماره موبایل یا ایمیل گوگل)، آگهی‌ها و پیام‌های داخل
                    سامانه، و در صورت درخواست کاربر برای تکمیل احراز هویت، کد ملی و ۴ رقم آخر کارت بانکی
                    (صرفاً برای بررسی مدیریت و جلوگیری از تخلف).
                  </p>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2">
                  <h2 className="font-bold text-base text-[#111827] dark:text-white">
                    نمایش عمومی و امنیت نشست‌ها
                  </h2>
                  <p>
                    کد ملی، ۴ رقم آخر کارت بانکی، آدرس دقیق و اطلاعات تماس محرمانه هرگز در صفحه عمومی
                    آگهی‌ها نمایش داده نمی‌شوند. نشست‌های ورود با کوکی‌های امن و قابلیت «خروج از همه
                    دستگاه‌ها» محافظت می‌شوند.
                  </p>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-2">
                  <h2 className="font-bold text-base text-[#111827] dark:text-white">
                    عکس‌های صورت‌جلسه و درخواست حذف حساب
                  </h2>
                  <p>
                    تصاویر ثبت‌شده در صورت‌جلسه تحویل و بازگشت فقط برای مالک و اجاره‌گیرنده همان قرارداد
                    قابل مشاهده است. هر کاربر می‌تواند از طریق فرم تماس با پشتیبانی درخواست ویرایش یا
                    حذف اطلاعات حساب خود را ثبت کند.
                  </p>
                </section>
              </>
            )}
          </div>
        </div>
      )}

      {mode === 'contact' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                <MessageSquare className="w-4 h-4" />
                <span>درباره اجاره و پشتیبانی</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold">همراه شما در هر مرحله</h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-8">
                هدف «اجاره» ایجاد بستری ساده، شفاف و بدون کارمزد پنهان برای اجاره کالا، تجهیزات
                تخصصی و املاک در سراسر ایران است.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                <div>
                  <div className="font-bold text-sm">پشتیبانی و همکاری تجاری</div>
                  <div className="text-slate-500 mt-0.5" dir="ltr">
                    {settings?.supportEmail?.trim() || 'mehdi.kharazi.asl67@gmail.com'}
                  </div>
                  {settings?.supportPhone?.trim() && (
                    <div className="text-slate-500 mt-0.5 tabular-nums" dir="ltr">
                      {settings.supportPhone.trim()}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                <div>
                  <div className="font-bold text-sm">ساعات پاسخگویی</div>
                  <div className="text-slate-500 mt-0.5">
                    {settings?.supportHours?.trim() || 'شنبه تا پنج‌شنبه، ساعت ۹ تا ۲۰'}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                <div>
                  <div className="font-bold text-sm">گزارش تخلف یا اختلاف فوری</div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('safety')}
                    className="text-[#0F766E] dark:text-[#2DD4BF] font-semibold hover:underline mt-0.5 cursor-pointer"
                  >
                    رفتن به مرکز اعتماد و ثبت گزارش
                  </button>
                </div>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-4 text-sm"
          >
            <h2 className="text-lg font-bold">ارسال مستقیم پیام به تیم پشتیبانی</h2>
            <p className="text-xs text-slate-500">
              پیشنهاد، سوال درباره ثبت آگهی کسب‌وکارها یا درخواست حذف/ویرایش حساب را از اینجا ثبت کنید.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="block space-y-1.5">
                <span className="font-semibold">نام و نام خانوادگی</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="نام شما"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="font-semibold">شماره تماس یا ایمیل جهت پاسخ</span>
                <input
                  type="text"
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="0912... یا email@example.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                />
              </label>
            </div>
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold">متن پیام *</span>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  setSent(false);
                  setErr('');
                }}
                placeholder="پیام یا درخواست خود را بنویسید..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              />
            </label>
            {err && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {err}
              </div>
            )}
            {sent && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>پیام شما در سیستم پشتیبانی ثبت شد و در پنل مدیر بررسی خواهد شد.</span>
              </div>
            )}
            <button
              type="submit"
              disabled={sending}
              className="px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {sending ? 'در حال ارسال...' : 'ارسال پیام'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
