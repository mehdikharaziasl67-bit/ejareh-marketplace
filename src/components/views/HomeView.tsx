import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Clock,
  FileCheck2,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { fetchMarketplace } from '../../lib/api';
import { IRAN_CITIES, IRAN_PROVINCES } from '../../constants/iranCities';
import { HERO_IMAGE } from '../../constants/marketplace';
import type {
  Category,
  CategoryId,
  DesignConcept,
  Listing,
  OwnerProfile,
  UserRole,
} from '../../types/marketplace';
import { toPersianDigits } from '../../utils/format';
import { CategoryIcon } from '../ui/CategoryIcon';
import { ListingCard } from '../ui/ListingCard';

interface HomeViewProps {
  categories: Category[];
  listings: Listing[];
  /** Total active listings server-side (listings prop may be a single page). */
  totalListings?: number;
  owners: Record<string, OwnerProfile>;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onSelectListing: (id: string) => void;
  onSearchSubmit: (params: { query: string; categoryId: CategoryId | 'all'; city: string }) => void;
  onOpenWizard: () => void;
  onOpenGuides?: () => void;
  onOpenSafety: () => void;
  concept: DesignConcept;
  role: UserRole;
  onToggleRole: (role: UserRole) => void;
  compactMobile?: boolean;
  heroTitle?: string;
  heroSubtitle?: string;
}

const HOME_VISIBLE_STEP = 6;
const HOME_FETCH_PAGE_SIZE = 24;

export const HomeView: React.FC<HomeViewProps> = ({
  categories,
  listings,
  totalListings,
  owners,
  favorites,
  onToggleFavorite,
  onSelectListing,
  onSearchSubmit,
  onOpenWizard,
  onOpenGuides,
  onOpenSafety,
  concept,
  role,
  onToggleRole,
  compactMobile = false,
  heroTitle,
  heroSubtitle,
}) => {
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState<CategoryId | 'all'>('all');
  const [city, setCity] = useState('همه شهرها');
  const [activeTab, setActiveTab] = useState<'popular' | 'new' | 'nearby' | 'recommended'>('popular');
  const [visibleCount, setVisibleCount] = useState<number>(HOME_VISIBLE_STEP);
  const [extraListings, setExtraListings] = useState<Listing[]>([]);
  const [extraOwners, setExtraOwners] = useState<Record<string, OwnerProfile>>({});
  const [serverPage, setServerPage] = useState<number>(1);
  const [serverTotal, setServerTotal] = useState<number>(totalListings ?? listings.length);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false);

  const listingsSectionRef = useRef<HTMLElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const fetchingRef = useRef<boolean>(false);

  const isClassic = concept === 'classic';
  const isForcedDark = concept === 'dark';

  useEffect(() => {
    setServerTotal((prev) => Math.max(prev, totalListings ?? listings.length));
  }, [totalListings, listings.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit({ query, categoryId, city });
  };

  // Merge initial prop listings with any additionally paginated pages without duplicates
  const allListings = useMemo(() => {
    const seen = new Set<string>();
    const merged: Listing[] = [];
    for (const item of [...listings, ...extraListings]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [listings, extraListings]);

  const allOwners = useMemo(
    () => ({ ...owners, ...extraOwners }),
    [owners, extraOwners]
  );

  const filteredTabListings = useMemo(() => {
    const filtered = allListings.filter((item) => {
      if (activeTab === 'popular') return item.featured;
      if (activeTab === 'new') return item.isNew;
      if (activeTab === 'nearby') return item.city === 'تهران' || item.city === 'کرج';
      if (activeTab === 'recommended') return item.recommended;
      return true;
    });
    return filtered.length > 0 ? filtered : allListings;
  }, [allListings, activeTab]);

  const displayListings = filteredTabListings.slice(0, visibleCount);
  const hasMoreLocal = visibleCount < filteredTabListings.length;
  const hasMoreRemote = allListings.length < serverTotal;
  const hasMore = hasMoreLocal || hasMoreRemote;

  const loadMoreListings = useCallback(async () => {
    if (fetchingRef.current) return;
    if (hasMoreLocal) {
      setVisibleCount((prev) => prev + HOME_VISIBLE_STEP);
      return;
    }
    if (!hasMoreRemote) return;

    fetchingRef.current = true;
    setLoadingMore(true);
    try {
      const nextPage = serverPage + 1;
      const data = await fetchMarketplace({
        page: nextPage,
        limit: HOME_FETCH_PAGE_SIZE,
      });
      if (data.listings.length > 0) {
        const existingIds = new Set(allListings.map((x) => x.id));
        const fresh = data.listings.filter((x) => !existingIds.has(x.id));
        setExtraListings((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...fresh.filter((x) => !seen.has(x.id))];
        });
        setExtraOwners((prev) => ({ ...prev, ...data.owners }));
        setServerPage(nextPage);
        setVisibleCount((prev) => prev + HOME_VISIBLE_STEP);
        if (fresh.length === 0) {
          setServerTotal(allListings.length);
        } else if (data.pagination?.total !== undefined) {
          setServerTotal(data.pagination.total);
        }
      } else {
        setServerTotal(allListings.length);
      }
    } catch {
      // Silently ignore transient scroll fetch failures; next scroll will retry
    } finally {
      fetchingRef.current = false;
      setLoadingMore(false);
    }
  }, [allListings, hasMoreLocal, hasMoreRemote, serverPage]);

  // Reset visible slice when user switches tabs so each tab starts neatly at the first row
  const handleSelectTab = (nextTab: typeof activeTab) => {
    setActiveTab(nextTab);
    setVisibleCount(HOME_VISIBLE_STEP);
  };

  // Infinite scroll observer near the bottom of the home listings grid
  useEffect(() => {
    if (compactMobile || !hasMore) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMoreListings();
        }
      },
      { rootMargin: '280px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [compactMobile, hasMore, loadMoreListings]);

  // Track scroll position to reveal the floating "back to first/newest listings" arrow
  useEffect(() => {
    if (compactMobile || typeof window === 'undefined') return;
    const handleScroll = () => {
      const section = listingsSectionRef.current;
      if (!section) {
        setShowBackToTop(window.scrollY > 520);
        return;
      }
      const rect = section.getBoundingClientRect();
      // Show arrow once user has scrolled down past the header/first row of listings
      setShowBackToTop(rect.top < -180);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [compactMobile]);

  const handleBackToNewestRow = () => {
    setActiveTab('new');
    setVisibleCount(HOME_VISIBLE_STEP);
    if (listingsSectionRef.current) {
      listingsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const surfaceText = isForcedDark ? 'text-white' : 'text-[#111827] dark:text-white';
  const mutedText = isForcedDark ? 'text-slate-400' : 'text-[#64748B] dark:text-slate-400';

  // Mobile-first compact layout when inside smartphone prototype frame
  if (compactMobile) {
    return (
      <div className="space-y-5 pb-6">
        {/* Mobile Role Switcher */}
        <div className="px-4 pt-3 flex items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-xs w-full">
            <button
              type="button"
              onClick={() => onToggleRole('renter')}
              className={`flex-1 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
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
              className={`flex-1 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                role === 'owner'
                  ? 'bg-white dark:bg-slate-700 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              صاحب کالا
            </button>
          </div>
        </div>

        {/* Search Input */}
        <form onSubmit={handleSubmit} className="px-4">
          <div className="flex items-center gap-2 px-3.5 h-12 rounded-2xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B]">
            <Search className="w-5 h-5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="دنبال چی می‌گردی؟ مثلاً دوربین، دریل..."
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </div>
        </form>

        {/* Horizontal Categories */}
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-4 py-0.5">
          {categories.slice(0, 7).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSearchSubmit({ query: '', categoryId: cat.id, city })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer hover:border-[#14B8A6]"
            >
              <CategoryIcon name={cat.iconName} className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>{cat.shortName}</span>
            </button>
          ))}
        </div>

        {/* Section Title & Divar-style cards */}
        <div className="px-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">جدیدترین اجاره‌ها</h2>
            <button
              type="button"
              onClick={() => onSearchSubmit({ query: '', categoryId: 'all', city: 'همه شهرها' })}
              className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
            >
              مشاهده همه
            </button>
          </div>

          <div className="space-y-3">
            {listings.slice(0, 5).map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                owner={owners[item.ownerId]}
                isFavorite={favorites.includes(item.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectListing}
                layout="mobile-horizontal"
                concept={concept}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-12 lg:space-y-16 pb-16">
      {/* HERO SECTION */}
      <section className={isClassic ? 'bg-white border-b border-[#E5E7EB]' : 'relative overflow-hidden bg-[#111827] text-white'}>
        {!isClassic && (
          <>
            <img
              src={HERO_IMAGE}
              alt="مجموعه‌ای از کالاهای آماده اجاره شامل دوربین، پهپاد و جعبه ابزار"
              referrerPolicy="no-referrer"
              className="hidden md:block absolute inset-0 w-full h-full object-cover object-left opacity-80"
            />
            {/* Seamless horizontal RTL scrim that blends the studio photo edge smoothly into deep navy */}
            <div
              className="hidden md:block absolute inset-0"
              style={{
                background:
                  'linear-gradient(270deg, #111827 0%, #111827 40%, rgba(17,24,39,0.92) 54%, rgba(17,24,39,0.45) 75%, rgba(17,24,39,0.18) 100%)',
              }}
            />
          </>
        )}

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 lg:py-24">
          <div className="max-w-2xl space-y-5">
            <h1
              className={`text-3xl sm:text-4xl lg:text-[46px] font-extrabold leading-[1.28] tracking-tight text-balance ${
                isClassic ? 'text-[#111827]' : 'text-white'
              }`}
            >
              {heroTitle?.trim() || 'هر چیزی که نیاز داری، لازم نیست بخری؛ اجاره کن!'}
            </h1>
            <p
              className={`text-sm sm:text-base lg:text-lg leading-relaxed max-w-xl ${
                isClassic ? 'text-slate-600' : 'text-slate-300'
              }`}
            >
              {heroSubtitle?.trim() ||
                'دوربین حرفه‌ای، ابزار تخصصی، خودرو یا اقامتگاه را مستقیماً از مالکان واقعی با شفافیت کامل در اجاره‌بها و ودیعه قابل بازگشت اجاره کنید.'}
            </p>

            {/* Primary CTA row */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onSearchSubmit({ query, categoryId, city })}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-sm font-bold whitespace-nowrap transition-colors cursor-pointer"
              >
                <span>کشف کالاها</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenWizard}
                className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                  isClassic
                    ? 'border-slate-300 text-slate-900 hover:bg-slate-50'
                    : 'border-white/25 text-white hover:bg-white/10'
                }`}
              >
                <span>ثبت کالای من</span>
              </button>
            </div>
          </div>

          {/* Unified Prominent Search Bar */}
          <form
            onSubmit={handleSubmit}
            className="mt-10 max-w-5xl rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] p-2.5 shadow-lg shadow-black/10 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-[#111827] dark:text-white"
          >
            <div className="md:col-span-5 flex items-center gap-2.5 px-3.5 h-12 rounded-xl bg-slate-50 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800">
              <Search className="w-5 h-5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="مثلاً دوربین، دریل، دوچرخه یا ویلا..."
                className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>

            <div className="md:col-span-3 flex items-center px-3 h-12 rounded-xl bg-slate-50 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value as CategoryId | 'all')}
                aria-label="انتخاب دسته‌بندی"
                className="w-full bg-transparent text-sm outline-none cursor-pointer"
              >
                <option value="all" className="text-slate-900">
                  همه دسته‌ها
                </option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id} className="text-slate-900">
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center gap-1.5 px-3 h-12 rounded-xl bg-slate-50 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="انتخاب شهر"
                className="w-full bg-transparent text-sm outline-none cursor-pointer"
              >
                <option value="همه شهرها" className="text-slate-900">
                  همه شهرها
                </option>
                {IRAN_PROVINCES.map((prov) => (
                  <optgroup key={prov} label={prov} className="text-slate-900">
                    {IRAN_CITIES.filter((c) => c.province === prov).map((c) => (
                      <option key={c.name} value={c.name} className="text-slate-900">
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="md:col-span-2 h-12 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>جستجو</span>
            </button>
          </form>
        </div>
      </section>

      {/* TRUST STRIP (preserved & elevated from user's reference screenshot) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 lg:-mt-8">
        <div
          className={`grid grid-cols-2 lg:grid-cols-4 gap-4 py-5 px-6 rounded-2xl border ${
            isForcedDark
              ? 'bg-[#111827] border-[#1E293B] text-slate-200'
              : 'bg-white dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B]'
          }`}
        >
          {[
            { icon: ShieldCheck, title: 'پروفایل‌های قابل اعتماد', sub: 'تفکیک شفاف وضعیت تأیید مالک' },
            { icon: FileCheck2, title: 'شفافیت در شرایط اجاره', sub: 'قوانین و مدارک پیش از رزرو' },
            { icon: Wallet, title: 'کارمزد ۰٪ از اجاره‌گیرنده', sub: 'جداسازی اجاره‌بها از ودیعه و رسید دیجیتال' },
            { icon: Clock, title: 'صرفه‌جویی در زمان و هزینه', sub: 'اجاره دقیقاً برای مدت نیاز' },
          ].map(({ icon: Icon, title, sub }) => (
            <div key={title} className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className={`text-sm font-bold leading-snug ${surfaceText}`}>{title}</div>
                <div className={`text-xs mt-0.5 leading-snug ${mutedText}`}>{sub}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className={`text-xl sm:text-2xl font-extrabold ${surfaceText}`}>
              دسته‌بندی‌های اصلی
            </h2>
            <p className={`text-sm mt-1 ${mutedText}`}>
              سریع‌ترین راه رسیدن به کالای مورد نیازتان
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSearchSubmit({ query: '', categoryId: 'all', city: 'همه شهرها' })}
            className="text-sm font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            مشاهده همه
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-5 gap-3">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSearchSubmit({ query: '', categoryId: cat.id, city: 'همه شهرها' })}
              className={`group flex items-center gap-3 p-3.5 rounded-2xl border text-right transition-all cursor-pointer ${
                isForcedDark
                  ? 'bg-[#111827] border-[#1E293B] hover:border-teal-500/60 text-white'
                  : 'bg-white dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6]'
              }`}
            >
              <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-teal-50 dark:group-hover:bg-teal-950/60 text-slate-700 dark:text-slate-200 group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] flex items-center justify-center shrink-0 transition-colors">
                <CategoryIcon name={cat.iconName} className="w-5 h-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold truncate">{cat.shortName}</span>
                <span className={`block text-[11px] tabular-nums ${mutedText}`}>
                  {toPersianDigits(cat.count)} آگهی
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* CURATED LISTINGS (Popular / New / Nearby / Recommended tabs + Infinite Scroll) */}
      <section
        ref={listingsSectionRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 scroll-mt-24"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className={`text-xl sm:text-2xl font-extrabold ${surfaceText}`}>
              کالاهای آماده اجاره
            </h2>
            <p className={`text-sm mt-1 ${mutedText}`}>
              قیمت‌های روزانه و ودیعه به تومان و به صورت شفاف درج شده‌اند
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto no-scrollbar max-w-full">
            {[
              { id: 'popular', label: 'محبوب‌ترین‌ها' },
              { id: 'new', label: 'جدیدترین‌ها' },
              { id: 'nearby', label: 'نزدیک به شما' },
              { id: 'recommended', label: 'پیشنهادی' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id as typeof activeTab)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-[#111827] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop & Tablet Grid */}
        <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayListings.map((item) => (
            <ListingCard
              key={item.id}
              listing={item}
              owner={allOwners[item.ownerId]}
              isFavorite={favorites.includes(item.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectListing}
              concept={concept}
            />
          ))}
        </div>

        {/* Mobile Divar-inspired horizontal list */}
        <div className="sm:hidden space-y-3">
          {displayListings.map((item) => (
            <ListingCard
              key={item.id}
              listing={item}
              owner={allOwners[item.ownerId]}
              isFavorite={favorites.includes(item.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectListing}
              layout="mobile-horizontal"
              concept={concept}
            />
          ))}
        </div>

        {/* Infinite scroll sentinel & status */}
        <div ref={sentinelRef} className="flex flex-col items-center justify-center pt-2 min-h-[2.5rem]">
          {loadingMore ? (
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>در حال بارگذاری آگهی‌های بیشتر...</span>
            </div>
          ) : !hasMore && displayListings.length > 0 ? (
            <p className={`text-xs ${mutedText}`}>
              همه {toPersianDigits(displayListings.length)} آگهی نمایش داده شد
            </p>
          ) : null}
        </div>
      </section>

      {/* Floating sleek arrow to jump back quickly to the first row & newest listings */}
      <button
        type="button"
        onClick={handleBackToNewestRow}
        aria-label="بازگشت به ردیف اول و جدیدترین آگهی‌ها"
        title="بازگشت به ردیف اول و جدیدترین آگهی‌ها"
        className={`fixed bottom-6 right-5 sm:right-7 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-full bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white shadow-xl shadow-teal-950/25 border border-white/20 backdrop-blur-sm transition-all duration-300 cursor-pointer group ${
          showBackToTop
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center transition-transform duration-200 group-hover:-translate-y-0.5">
          <ArrowUp className="w-4 h-4" />
        </span>
        <span className="hidden sm:inline text-xs font-bold whitespace-nowrap">
          ردیف اول و جدیدترین‌ها
        </span>
      </button>

      {/* HOW IT WORKS & HYBRID EDITORIAL SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div
          className={`lg:col-span-7 rounded-2xl border p-6 sm:p-8 flex flex-col justify-between ${
            isForcedDark
              ? 'bg-[#111827] border-[#1E293B]'
              : 'bg-white dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B]'
          }`}
        >
          <div>
            <h2 className={`text-xl font-extrabold ${surfaceText}`}>اجاره در ۳ مرحله ساده</h2>
            <p className={`mt-1 text-sm ${mutedText}`}>
              به‌جای هزینه سنگین خرید وسایل کم‌مصرف، هوشمندانه اجاره کنید.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              {
                step: '۰۱',
                title: 'جستجو و مقایسه',
                desc: 'کالا را بر اساس شهر، بودجه، ودیعه و امتیاز مالک پیدا کنید.',
              },
              {
                step: '۰۲',
                title: 'انتخاب تاریخ و هماهنگی',
                desc: 'مدت اجاره را بزنید، هزینه شفاف را ببینید و با مالک گفتگو کنید.',
              },
              {
                step: '۰۳',
                title: 'تحویل و بازگشت آسان',
                desc: 'دریافت حضوری یا با پیک و بازگرداندن ودیعه پس از پایان بازه.',
              },
            ].map((item) => (
              <div key={item.step} className="space-y-2">
                <div className="text-xl font-extrabold text-[#14B8A6] tabular-nums">{item.step}</div>
                <div className={`text-sm font-bold ${surfaceText}`}>{item.title}</div>
                <p className={`text-xs leading-relaxed ${mutedText}`}>{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs">
            <button
              type="button"
              onClick={onOpenSafety}
              className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
            >
              مطالعه اصول اعتماد و امنیت
            </button>
            {onOpenGuides && (
              <button
                type="button"
                onClick={onOpenGuides}
                className={`font-medium hover:underline cursor-pointer ${mutedText}`}
              >
                مطالعه راهنما و چک‌لیست‌های اجاره ایمن
              </button>
            )}
          </div>
        </div>

        {/* Navy Hybrid Callout */}
        <div className="lg:col-span-5 rounded-2xl bg-[#111827] text-white p-6 sm:p-8 flex flex-col justify-between border border-slate-800">
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#2DD4BF]">کسب درآمد از وسایل بلااستفاده</div>
            <h2 className="text-xl sm:text-2xl font-extrabold leading-snug text-balance">
              کالای ارزشمندی دارید که همیشه استفاده نمی‌شود؟
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              تنها با پرداخت هزینه ثابت ثبت آگهی (مانند دیوار) و بدون هیچ کارمزدی از مبلغ اجاره،
              آگهی کالا یا ملک خود را منتشر کنید و مستقیم با اجاره‌گیرنده تسویه نمایید.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenWizard}
              className="px-5 py-3 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-sm font-bold whitespace-nowrap transition-colors cursor-pointer"
            >
              ثبت اولین آگهی
            </button>
            <button
              type="button"
              onClick={onOpenSafety}
              className="px-4 py-3 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
            >
              قوانین مالکین
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
