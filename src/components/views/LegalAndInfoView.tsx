import React, { useState } from 'react';
import {
  Bug,
  CheckCircle2,
  ChevronDown,
  Clock,
  Globe,
  Headphones,
  HelpCircle,
  Lightbulb,
  Lock,
  Mail,
  MessageSquare,
  MessageSquareWarning,
  Phone,
  Scale,
  Send,
  ShieldCheck,
  Smartphone,
  Star,
  ThumbsUp,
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
  const [supportTab, setSupportTab] = useState<'support' | 'feedback'>('support');

  // Support ticket state
  const [supportCategory, setSupportCategory] = useState<string>('مشکل فنی');
  const [orderOrListingRef, setOrderOrListingRef] = useState('');
  const [name, setName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');

  // Website & App feedback / suggestions state
  const [feedbackPlatform, setFeedbackPlatform] = useState<'وب‌سایت' | 'اپلیکیشن موبایل' | 'وب‌سایت و اپلیکیشن'>('وب‌سایت و اپلیکیشن');
  const [feedbackKind, setFeedbackKind] = useState<'انتقاد / نقطه ضعف' | 'پیشنهاد ویژگی جدید' | 'گزارش خطا (باگ)' | 'تجربه مثبت'>('انتقاد / نقطه ضعف');
  const [feedbackArea, setFeedbackArea] = useState<string>('صفحه اصلی و جستجو');
  const [feedbackRating, setFeedbackRating] = useState<number>(0);
  const [feedbackTitle, setFeedbackTitle] = useState('');
  const [feedbackContact, setFeedbackContact] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackErr, setFeedbackErr] = useState('');

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSent(false);
    if (message.trim().length < 8) {
      setErr('لطفاً شرح درخواست پشتیبانی خود را کامل‌تر بنویسید (حداقل ۸ حرف).');
      return;
    }
    setSending(true);
    try {
      const composed = [
        `بخش: پشتیبانی (${supportCategory})`,
        orderOrListingRef.trim() ? `کد سفارش/آگهی: ${orderOrListingRef.trim()}` : '',
        name.trim() ? `نام: ${name.trim()}` : '',
        contactInfo.trim() ? `راه تماس: ${contactInfo.trim()}` : '',
        `شرح: ${message.trim()}`,
      ]
        .filter(Boolean)
        .join(' | ');
      await apiSubmitSafetyReport({
        reportType: 'dispute',
        targetRef: `پشتیبانی · ${supportCategory}`.slice(0, 160),
        description: composed.slice(0, 2000),
      });
      setSent(true);
      setOrderOrListingRef('');
      setName('');
      setContactInfo('');
      setMessage('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'ثبت درخواست پشتیبانی انجام نشد.');
    } finally {
      setSending(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackErr('');
    setFeedbackSent(false);
    if (feedbackText.trim().length < 8) {
      setFeedbackErr('لطفاً جزئیات انتقاد یا پیشنهاد خود را بنویسید (حداقل ۸ حرف).');
      return;
    }
    setFeedbackSending(true);
    try {
      const composed = [
        `پلتفرم: ${feedbackPlatform}`,
        `نوع بازخورد: ${feedbackKind}`,
        `بخش: ${feedbackArea}`,
        feedbackRating > 0 ? `امتیاز رضایت: ${feedbackRating} از 5` : '',
        feedbackTitle.trim() ? `عنوان: ${feedbackTitle.trim()}` : '',
        feedbackContact.trim() ? `راه تماس: ${feedbackContact.trim()}` : '',
        `متن: ${feedbackText.trim()}`,
      ]
        .filter(Boolean)
        .join(' | ');
      await apiSubmitSafetyReport({
        reportType: 'dispute',
        targetRef: `بازخورد ${feedbackPlatform} · ${feedbackKind}`.slice(0, 160),
        description: composed.slice(0, 2000),
      });
      setFeedbackSent(true);
      setFeedbackTitle('');
      setFeedbackContact('');
      setFeedbackText('');
      setFeedbackRating(0);
    } catch (error) {
      setFeedbackErr(error instanceof Error ? error.message : 'ارسال بازخورد انجام نشد.');
    } finally {
      setFeedbackSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-20 space-y-8">
      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 border-b border-[#E2E8F0] dark:border-[#1E293B] overflow-x-auto no-scrollbar">
        {[
          { id: 'terms' as const, label: 'قوانین و مقررات' },
          { id: 'privacy' as const, label: 'حریم خصوصی' },
          { id: 'contact' as const, label: 'پشتیبانی و انتقادات و پیشنهادات' },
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
        <div className="space-y-8">
          {/* Header & section switcher */}
          <div className="rounded-3xl border border-[#E2E8F0] dark:border-[#1E293B] bg-gradient-to-l from-teal-50/90 via-white to-slate-50 dark:from-teal-950/30 dark:via-[#111827] dark:to-[#0F172A] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                <Headphones className="w-4 h-4" />
                <span>مرکز پشتیبانی و بهبود پلتفرم اجاره</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold">
                پشتیبانی، انتقادات و پیشنهادات
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-8">
                برای حل سریع مشکلات سفارش‌ها، پرداخت، آگهی‌ها یا ارسال انتقادها و پیشنهادهای
                خود جهت بررسی نقاط ضعف و رشد وب‌سایت و اپلیکیشن، از بخش‌های زیر استفاده کنید.
              </p>
            </div>

            <div className="inline-flex items-center p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 shrink-0 self-start lg:self-center">
              <button
                type="button"
                onClick={() => setSupportTab('support')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  supportTab === 'support'
                    ? 'bg-white dark:bg-[#111827] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Headphones className="w-4 h-4" />
                <span>پشتیبانی</span>
              </button>
              <button
                type="button"
                onClick={() => setSupportTab('feedback')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  supportTab === 'feedback'
                    ? 'bg-white dark:bg-[#111827] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Lightbulb className="w-4 h-4" />
                <span>انتقادات و پیشنهادات</span>
              </button>
            </div>
          </div>

          {supportTab === 'support' ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Support info sidebar */}
                <div className="lg:col-span-4 space-y-4">
                  <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4 text-xs">
                    <h2 className="font-bold text-sm">راه‌های ارتباط با پشتیبانی</h2>
                    <div className="flex items-start gap-3">
                      <Mail className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white">ایمیل پشتیبانی</div>
                        <div className="text-slate-500 mt-0.5 break-all" dir="ltr">
                          {settings?.supportEmail?.trim() || 'mehdi.kharazi.asl67@gmail.com'}
                        </div>
                      </div>
                    </div>
                    {settings?.supportPhone?.trim() && (
                      <div className="flex items-start gap-3">
                        <Phone className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">تلفن پاسخگویی</div>
                          <div className="text-slate-500 mt-0.5 tabular-nums" dir="ltr">
                            {settings.supportPhone.trim()}
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="flex items-start gap-3">
                      <Clock className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">ساعات پاسخگویی</div>
                        <div className="text-slate-500 mt-0.5">
                          {settings?.supportHours?.trim() || 'شنبه تا پنج‌شنبه، ساعت ۹ تا ۲۰'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-3 text-xs">
                    <h2 className="font-bold text-sm">دسترسی سریع</h2>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('safety')}
                      className="w-full flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 hover:border-[#14B8A6] border border-transparent transition-colors cursor-pointer text-right"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                        مرکز اعتماد و گزارش تخلف
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('terms')}
                      className="w-full flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 hover:border-[#14B8A6] border border-transparent transition-colors cursor-pointer text-right"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <Scale className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                        قوانین و مقررات استفاده
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSupportTab('feedback')}
                      className="w-full flex items-center justify-between gap-2 p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-900/50 text-[#0F766E] dark:text-[#2DD4BF] transition-colors cursor-pointer text-right"
                    >
                      <span className="inline-flex items-center gap-2 font-bold">
                        <Lightbulb className="w-4 h-4" />
                        ثبت انتقاد یا پیشنهاد برای سایت و اپ
                      </span>
                    </button>
                  </div>
                </div>

                {/* Support ticket form */}
                <form
                  onSubmit={handleContactSubmit}
                  className="lg:col-span-8 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-5 text-sm"
                >
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold flex items-center gap-2">
                      <MessageSquare className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>ثبت درخواست پشتیبانی</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      درخواست شما مستقیماً در صف بررسی تیم پشتیبانی و پنل مدیر ثبت می‌شود.
                    </p>
                  </div>

                  <div className="space-y-2 text-xs">
                    <span className="font-semibold block">موضوع درخواست</span>
                    <div className="flex flex-wrap gap-2">
                      {[
                        'مشکل فنی',
                        'پرداخت و مالی',
                        'آگهی و انتشار',
                        'احراز هویت',
                        'اختلاف یا تخلف',
                        'سؤال عمومی',
                      ].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSupportCategory(cat)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                            supportCategory === cat
                              ? 'bg-[#0F766E] text-white border-[#0F766E] dark:bg-[#14B8A6] dark:border-[#14B8A6]'
                              : 'bg-slate-50 dark:bg-slate-900 border-[#E2E8F0] dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#14B8A6]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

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
                    <span className="font-semibold">کد سفارش یا شناسه آگهی (اختیاری)</span>
                    <input
                      type="text"
                      value={orderOrListingRef}
                      onChange={(e) => setOrderOrListingRef(e.target.value)}
                      placeholder="مثلاً INV-4829105736 یا عنوان آگهی"
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs">
                    <span className="font-semibold">شرح مشکل یا درخواست *</span>
                    <textarea
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        setSent(false);
                        setErr('');
                      }}
                      placeholder="مشکل یا درخواست خود را با جزئیات بنویسید..."
                      className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                    />
                  </label>

                  {err && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                      {err}
                    </div>
                  )}
                  {sent && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        درخواست پشتیبانی شما با موفقیت ثبت شد و در پنل مدیر پیگیری خواهد شد.
                      </span>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{sending ? 'در حال ارسال...' : 'ثبت درخواست پشتیبانی'}</span>
                  </button>
                </form>
              </div>

              {/* Support FAQ */}
              <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <h2 className="text-lg font-bold">پاسخ به سوالات پرتکرار پشتیبانی</h2>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {[
                    {
                      q: 'پرداخت کارت‌به‌کارت من چه زمانی تایید می‌شود؟',
                      a: 'پس از ثبت کد رهگیری، چهار رقم آخر کارت و تصویر رسید واقعی در بخش «مالی و ارتقا»، رسید شما توسط تیم مدیریت بررسی و در کوتاه‌ترین زمان تایید می‌شود.',
                    },
                    {
                      q: 'چرا آگهی من در وضعیت «در انتظار پرداخت هزینه ثبت» مانده است؟',
                      a: 'در صورت اتمام سهمیه آگهی رایگان، انتشار آگهی نیازمند پرداخت هزینه ثبت از طریق بخش «مالی و ارتقا» یا دکمه «پرداخت و تکمیل سفارش» در اعلان‌ها است.',
                    },
                    {
                      q: 'تفاوت پله، فوری و نردبان چیست و چگونه اعمال می‌شوند؟',
                      a: 'وضعیت‌های «فوری» و «پله» آگهی شما را در صدر صفحه اصلی و نتایج جستجو نمایش می‌دهند (فقط روی آگهی‌های فعال و تا سقف اعتبار دوره فعلی). «نردبان» نیز تاریخ به‌روزرسانی آگهی را بالا می‌آورد.',
                    },
                    {
                      q: 'چطور می‌توانم درخواست ویرایش یا حذف اطلاعات حساب کاربری بدهم؟',
                      a: 'می‌توانید از همین فرم با انتخاب موضوع «احراز هویت» یا «سؤال عمومی» درخواست خود را ثبت کنید تا توسط تیم پشتیبانی بررسی شود.',
                    },
                  ].map((item) => (
                    <details key={item.q} className="group py-3.5 text-sm">
                      <summary className="flex items-center justify-between gap-3 font-semibold cursor-pointer list-none">
                        <span>{item.q}</span>
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 transition-transform group-open:rotate-180" />
                      </summary>
                      <p className="mt-2.5 text-xs leading-7 text-slate-600 dark:text-slate-300">
                        {item.a}
                      </p>
                    </details>
                  ))}
                </div>
              </section>
            </div>
          ) : (
            /* Website & App Feedback / Criticism / Suggestions Section */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-3 text-xs leading-7 text-slate-600 dark:text-slate-300">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-[#111827] dark:text-white">
                    <Lightbulb className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>چرا بازخورد شما مهم است؟</span>
                  </div>
                  <p>
                    تمام انتقادها، گزارش خطاها و پیشنهادهای شما برای شناسایی نقاط ضعف، رفع
                    مشکلات و برنامه‌ریزی ویژگی‌های جدید در <strong>وب‌سایت</strong> و{' '}
                    <strong>اپلیکیشن موبایل</strong> به‌صورت مستقیم توسط تیم محصول و مدیریت
                    بررسی می‌شود.
                  </p>
                  <ul className="space-y-2 pt-1 text-slate-600 dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <MessageSquareWarning className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>ثبت نقاط ضعف و تجربه نامطلوب</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Bug className="w-4 h-4 text-rose-500 shrink-0" />
                      <span>گزارش خطای فنی یا نمایشی سایت و اپ</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                      <span>پیشنهاد امکانات و مسیرهای رشد جدید</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <ThumbsUp className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>بازخورد مثبت از بخش‌های خوب پلتفرم</span>
                    </li>
                  </ul>
                </div>
              </div>

              <form
                onSubmit={handleFeedbackSubmit}
                className="lg:col-span-8 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-5 text-sm"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-bold">فرم انتقادات و پیشنهادات سایت و اپلیکیشن</h2>
                  <p className="text-xs text-slate-500">
                    لطفاً مشخص کنید نظر شما مربوط به کدام بخش است تا سریع‌تر بررسی و اولویت‌بندی شود.
                  </p>
                </div>

                {/* Target Platform */}
                <div className="space-y-2 text-xs">
                  <span className="font-semibold block">بستر مربوطه</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'وب‌سایت' as const, label: 'وب‌سایت', Icon: Globe },
                      { id: 'اپلیکیشن موبایل' as const, label: 'اپلیکیشن موبایل', Icon: Smartphone },
                      { id: 'وب‌سایت و اپلیکیشن' as const, label: 'هر دو (سایت و اپ)', Icon: MessageSquare },
                    ].map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setFeedbackPlatform(id)}
                        className={`flex items-center justify-center gap-2 px-3 py-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          feedbackPlatform === id
                            ? 'bg-[#0F766E] text-white border-[#0F766E] dark:bg-[#14B8A6] dark:border-[#14B8A6]'
                            : 'bg-slate-50 dark:bg-slate-900 border-[#E2E8F0] dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#14B8A6]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Feedback Kind */}
                <div className="space-y-2 text-xs">
                  <span className="font-semibold block">نوع بازخورد</span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        'انتقاد / نقطه ضعف',
                        'پیشنهاد ویژگی جدید',
                        'گزارش خطا (باگ)',
                        'تجربه مثبت',
                      ] as const
                    ).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => setFeedbackKind(kind)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          feedbackKind === kind
                            ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#2DD4BF] border-[#14B8A6]'
                            : 'bg-slate-50 dark:bg-slate-900 border-[#E2E8F0] dark:border-[#1E293B] text-slate-700 dark:text-slate-300 hover:border-[#14B8A6]'
                        }`}
                      >
                        {kind}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <label className="block space-y-1.5">
                    <span className="font-semibold">بخش مربوطه</span>
                    <select
                      value={feedbackArea}
                      onChange={(e) => setFeedbackArea(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] cursor-pointer"
                    >
                      <option value="صفحه اصلی و جستجو">صفحه اصلی و جستجو</option>
                      <option value="ثبت و مدیریت آگهی">ثبت و مدیریت آگهی</option>
                      <option value="داشبورد و اعلان‌ها">داشبورد و اعلان‌ها</option>
                      <option value="پرداخت و مالی">پرداخت و مالی</option>
                      <option value="سرعت، ظاهر و تجربه کاربری">سرعت، ظاهر و تجربه کاربری</option>
                      <option value="سایر بخش‌ها">سایر بخش‌ها</option>
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-semibold">عنوان کوتاه (اختیاری)</span>
                    <input
                      type="text"
                      value={feedbackTitle}
                      onChange={(e) => setFeedbackTitle(e.target.value)}
                      placeholder="مثلاً پیشنهاد فیلتر جدید در جستجو"
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                    />
                  </label>
                </div>

                {/* Optional Rating */}
                <div className="space-y-2 text-xs">
                  <span className="font-semibold block">میزان رضایت کلی شما (اختیاری)</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        aria-label={`امتیاز ${star} از ۵`}
                        onClick={() => setFeedbackRating(star === feedbackRating ? 0 : star)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 transition-colors ${
                            star <= feedbackRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                    {feedbackRating > 0 && (
                      <span className="text-[11px] text-slate-500 mr-1">
                        {feedbackRating} از ۵
                      </span>
                    )}
                  </div>
                </div>

                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold">توضیحات انتقاد یا پیشنهاد *</span>
                  <textarea
                    rows={4}
                    required
                    value={feedbackText}
                    onChange={(e) => {
                      setFeedbackText(e.target.value);
                      setFeedbackSent(false);
                      setFeedbackErr('');
                    }}
                    placeholder="نقطه ضعف مشاهده‌شده، خطا یا پیشنهاد خود را برای بهبود و رشد سایت و اپلیکیشن بنویسید..."
                    className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  />
                </label>

                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold">شماره تماس یا ایمیل جهت پیگیری (اختیاری)</span>
                  <input
                    type="text"
                    value={feedbackContact}
                    onChange={(e) => setFeedbackContact(e.target.value)}
                    placeholder="0912... یا email@example.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  />
                </label>

                {feedbackErr && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                    {feedbackErr}
                  </div>
                )}
                {feedbackSent && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      سپاس از همراهی شما! انتقاد یا پیشنهادتان برای بررسی مشکلات و رشد سایت و
                      اپلیکیشن در پنل مدیریت ثبت شد.
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={feedbackSending}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{feedbackSending ? 'در حال ثبت...' : 'ثبت انتقاد یا پیشنهاد'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
