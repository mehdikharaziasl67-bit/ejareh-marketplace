import React from 'react';
import { Check, Eye, MapPin, ShieldCheck, Star } from 'lucide-react';
import type { DesignConcept, Listing } from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';
import { ListingMedia } from '../ui/ListingMedia';

interface ConceptComparisonViewProps {
  activeConcept: DesignConcept;
  onSelectConcept: (concept: DesignConcept) => void;
  sampleListing: Listing;
  onOpenMarketplace: () => void;
}

const PALETTE_TOKENS = [
  { name: 'Primary Teal', hex: '#14B8A6', role: 'اکشن و تأکید اصلی', swatch: 'bg-[#14B8A6]' },
  { name: 'Primary Dark', hex: '#0F766E', role: 'دکمه اصلی و کنتراست بالا', swatch: 'bg-[#0F766E]' },
  { name: 'Navy', hex: '#111827', role: 'متن اصلی و سکشن‌های ویژه', swatch: 'bg-[#111827]' },
  { name: 'Secondary Navy', hex: '#1E293B', role: 'سطوح تیره و کارت‌های تاریک', swatch: 'bg-[#1E293B]' },
  { name: 'Background', hex: '#F8FAFC', role: 'بوم پس‌زمینه صفحات روشن', swatch: 'bg-[#F8FAFC] border border-slate-300' },
  { name: 'Surface', hex: '#FFFFFF', role: 'کارت‌ها و پنل‌های اصلی', swatch: 'bg-white border border-slate-300' },
  { name: 'Border', hex: '#E2E8F0', role: 'خطوط جداکننده ظریف', swatch: 'bg-[#E2E8F0]' },
  { name: 'Text Secondary', hex: '#64748B', role: 'توضیحات و فراداده', swatch: 'bg-[#64748B]' },
];

export const ConceptComparisonView: React.FC<ConceptComparisonViewProps> = ({
  activeConcept,
  onSelectConcept,
  sampleListing,
  onOpenMarketplace,
}) => {
  const concepts: {
    id: DesignConcept;
    code: string;
    title: string;
    subtitle: string;
    recommended?: boolean;
    features: string[];
  }[] = [
    {
      id: 'classic',
      code: 'کانسپت A',
      title: 'بازار کلاسیک مدرن (الهام از دیوار)',
      subtitle: 'پس‌زمینه سفید، سطوح خاکستری روشن، حداقل سایه و حداکثر آشنایی برای کاربر ایرانی.',
      features: ['اسکن سریع لیست کالاها', 'مرزهای مینیمال و واضح', 'مناسب جستجو و مرور انبوه'],
    },
    {
      id: 'dark',
      code: 'کانسپت B',
      title: 'بازار تیره پرمیوم (Navy & Teal)',
      subtitle: 'پس‌زمینه سرمه‌ای عمیق با تأکید فیروزه‌ای و زمردی؛ ایده‌آل برای کالاهای تخصصی و عکاسی.',
      features: ['تضاد بصری قدرتمند برای عکس‌ها', 'حس لوکس و متفاوت', 'راحتی چشم در محیط کم‌نور'],
    },
    {
      id: 'hybrid',
      code: 'کانسپت C',
      title: 'ترکیبی مدرن (پیشنهاد نهایی)',
      subtitle: 'صفحات اصلی روشن و شفاف همراه با بخش‌های کلیدی سرمه‌ای، فیروزه‌ای و پشتیبانی کامل از حالت تاریک.',
      recommended: true,
      features: ['تعادل اعتماد، سادگی و مدرن‌بودن', 'هماهنگ با وب و اپ موبایل', 'پشتیبانی یکپارچه از حالت روشن و تاریک'],
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <div className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] mb-2">
            فاز ۱ و ۲ · مقایسه کانسپت‌های بصری و سیستم طراحی
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
            بررسی و مقایسه سه هویت بصری برای پلتفرم «اجاره»
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            هر یک از کانسپت‌های زیر را می‌توانید مستقیماً روی تمام صفحات بازار اعمال کنید. کانسپت C
            (ترکیبی مدرن) به عنوان جهت‌گیری پیش‌فرض انتخاب شده است.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenMarketplace}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Eye className="w-4 h-4" />
          <span>مشاهده بازار با تم فعلی</span>
        </button>
      </div>

      {/* Side-by-Side Concept Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {concepts.map((item) => {
          const isActive = activeConcept === item.id;
          const previewBg =
            item.id === 'dark'
              ? 'bg-[#0B1120] border-[#1E293B] text-white'
              : item.id === 'classic'
              ? 'bg-[#F5F5F5] border-[#E5E7EB] text-[#111827]'
              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#111827]';

          const innerCardBg =
            item.id === 'dark'
              ? 'bg-[#111827] border-[#1E293B] text-white'
              : 'bg-white border-[#E2E8F0] text-[#111827]';

          return (
            <div
              key={item.id}
              className={`flex flex-col rounded-2xl border p-5 transition-all ${
                isActive
                  ? 'border-[#14B8A6] ring-2 ring-[#14B8A6]/25 bg-white dark:bg-[#111827]'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {item.code}
                </span>
                {item.recommended ? (
                  <span className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                    پیشنهادی
                  </span>
                ) : null}
              </div>

              <h2 className="text-lg font-bold">{item.title}</h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed min-h-[3.2rem]">
                {item.subtitle}
              </p>

              {/* Live Mini-UI Preview Canvas */}
              <div className={`mt-5 rounded-xl border p-3.5 space-y-3 ${previewBg}`}>
                {/* Mini Header */}
                <div
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-[11px] font-semibold ${
                    item.id === 'hybrid'
                      ? 'bg-[#111827] text-white'
                      : item.id === 'dark'
                      ? 'bg-[#111827] border border-[#1E293B] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#14B8A6]" />
                    اجاره
                  </span>
                  <span className={item.id === 'classic' ? 'text-[#0F766E]' : 'text-[#2DD4BF]'}>
                    ثبت آگهی
                  </span>
                </div>

                {/* Mini Product Card */}
                <div className={`rounded-lg border overflow-hidden ${innerCardBg}`}>
                  <div className="aspect-[100/80] w-full">
                    <ListingMedia
                      src={sampleListing.images[0]}
                      alt={sampleListing.title}
                      artType={sampleListing.artType}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] opacity-70">
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="w-3 h-3" />
                        تهران، سعادت‌آباد
                      </span>
                      <span className="inline-flex items-center gap-0.5 tabular-nums">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {toPersianDigits('4.9')}
                      </span>
                    </div>
                    <div className="text-xs font-bold truncate">{sampleListing.title}</div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-current/10 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-[#14B8A6] font-medium">
                        <ShieldCheck className="w-3 h-3" />
                        تأیید شده
                      </span>
                      <span className="font-bold tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                        {formatToman(sampleListing.priceDaily)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <ul className="mt-5 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                {item.features.map((feat) => (
                  <li key={feat} className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => onSelectConcept(item.id)}
                className={`mt-6 w-full py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#111827] dark:bg-[#14B8A6] text-white'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#111827] dark:text-white'
                }`}
              >
                {isActive ? 'فعال در کل برنامه' : `اعمال ${item.code}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Design System Foundation */}
      <section className="pt-8 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-8">
        <div>
          <h2 className="text-xl font-bold">سیستم طراحی یکپارچه (توکن‌های رنگی و تایپوگرافی)</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            تمامی صفحات وب دسکتاپ، وب موبایل و پیش‌نمایش اپلیکیشن از این توکن‌ها و فونت Vazirmatn با
            پشتیبانی کامل RTL و اعداد هم‌عرض فارسی استفاده می‌کنند.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {PALETTE_TOKENS.map((token) => (
            <div
              key={token.hex}
              className="rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-3"
            >
              <div className={`h-14 w-full rounded-lg ${token.swatch}`} />
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-xs font-bold">{token.name}</span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                  {token.hex}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{token.role}</p>
            </div>
          ))}
        </div>

        {/* Typography Scale Specimen */}
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="text-sm font-bold">نمونه تایپوگرافی فارسی · فونت Vazirmatn</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {formatToman(1_200_000)}
            </span>
          </div>
          <div className="space-y-4">
            <div>
              <div className="text-xs text-slate-500 mb-1">تیتر اصلی (ExtraBold 36px)</div>
              <div className="text-2xl sm:text-3xl font-extrabold">
                هر چیزی که نیاز داری، لازم نیست بخری؛ اجاره کن!
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 mb-1">عنوان بخش (Bold 22px)</div>
              <div className="text-xl font-bold">جدیدترین تجهیزات عکاسی و ابزارآلات در تهران</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 mb-1">متن بدنه (Regular 15px · خوانایی ۱٫۷)</div>
              <p className="text-[15px] leading-7 text-slate-600 dark:text-slate-300 max-w-3xl">
                کلیه هزینه‌ها شامل اجاره‌بهای روزانه، هفتگی یا ماهانه و مبلغ ودیعه قابل بازگشت به
                صورت شفاف و مجزا در صفحه محصول نمایش داده می‌شود.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
