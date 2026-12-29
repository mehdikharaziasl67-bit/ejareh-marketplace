import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  List,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { fetchMarketplace } from '../../lib/api';
import { readRecentCities, pushRecentCities } from '../../lib/recentCities';
import { cityButtonLabel, formatCityList, splitCityList } from '../../lib/searchCity';
import { CityPickerDialog } from '../ui/CityPickerDialog';
import {
  MAX_SEARCH_DEPOSIT_SLIDER,
  MAX_SEARCH_PRICE_SLIDER,
  SEARCH_SORT_OPTIONS,
  isSameSearchFilters,
} from '../../types/marketplace';
import type {
  Category,
  CategoryId,
  DesignConcept,
  Listing,
  OwnerProfile,
  ProductCondition,
  RentalUnit,
  SearchFiltersSnapshot,
} from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';
import { getTodayDateOnly, toStartOfDay } from '../../utils/jalali';
import { JalaliDatePicker } from '../ui/JalaliDatePicker';
import { ListingCard } from '../ui/ListingCard';

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalIsoDate(raw: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(parsed.getTime()) ? null : toStartOfDay(parsed);
}

interface SearchResultsViewProps {
  categories: Category[];
  owners: Record<string, OwnerProfile>;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onSelectListing: (id: string) => void;
  /** Seeds the selected listing into the app-level cache (instant detail view). */
  onCacheListing?: (listing: Listing, owner?: OwnerProfile) => void;
  initialQuery: string;
  initialCategory: CategoryId | 'all';
  initialCity: string;
  /** Restorable advanced filters (kept by the shell across detail visits). */
  initialRentalUnit?: RentalUnit;
  initialMaxPrice?: number;
  initialMaxDeposit?: number;
  initialVerifiedOnly?: boolean;
  initialCondition?: ProductCondition | 'all';
  initialAvailableDate?: string;
  initialSortBy?: SortKey;
  initialViewMode?: 'grid' | 'list';
  initialPage?: number;
  /**
   * Reports every filter change so the shell can restore the exact same
   * filters when the user comes back from a listing detail
   * («بازگشت به نتایج»). Optional: without it the view is self-contained.
   */
  onFiltersChange?: (filters: SearchFiltersSnapshot) => void;
  concept: DesignConcept;
  compactMobile?: boolean;
}

type SortKey = SearchFiltersSnapshot['sortBy'];

export const SearchResultsView: React.FC<SearchResultsViewProps> = ({
  categories,
  owners,
  favorites,
  onToggleFavorite,
  onSelectListing,
  onCacheListing,
  initialQuery,
  initialCategory,
  initialCity,
  initialRentalUnit = 'daily',
  initialMaxPrice = MAX_SEARCH_PRICE_SLIDER,
  initialMaxDeposit = MAX_SEARCH_DEPOSIT_SLIDER,
  initialVerifiedOnly = false,
  initialCondition = 'all',
  initialAvailableDate = '',
  initialSortBy = 'priority',
  initialViewMode = 'grid',
  initialPage = 1,
  onFiltersChange,
  concept,
  compactMobile = false,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState<CategoryId | 'all'>(initialCategory);
  const [city, setCity] = useState(initialCity);
  const [cityDialogOpen, setCityDialogOpen] = useState(false);
  const [recentCities, setRecentCities] = useState<string[]>([]);
  const selectedCities = useMemo(() => splitCityList(city), [city]);
  const [rentalUnit, setRentalUnit] = useState<RentalUnit>(initialRentalUnit);
  const [maxPrice, setMaxPrice] = useState<number>(initialMaxPrice);
  const [maxDeposit, setMaxDeposit] = useState<number>(initialMaxDeposit);
  const [verifiedOnly, setVerifiedOnly] = useState(initialVerifiedOnly);
  const [condition, setCondition] = useState<ProductCondition | 'all'>(initialCondition);
  const [availableDate, setAvailableDate] = useState(initialAvailableDate);
  const [sortBy, setSortBy] = useState<SortKey>(initialSortBy);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(initialViewMode);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [showSkeletonPreview, setShowSkeletonPreview] = useState(false);
  const stickySentinelRef = useRef<HTMLDivElement>(null);
  const [isSearchBarStuck, setIsSearchBarStuck] = useState(false);
  const todayDate = useMemo(() => getTodayDateOnly(), []);

  useEffect(() => {
    if (compactMobile) return;
    let ticking = false;

    const updateStuckState = () => {
      const sentinel = stickySentinelRef.current;
      if (!sentinel) return;
      const utilityHidden = document.documentElement.dataset.utilityBar === 'hidden';
      const stickyTop = window.innerWidth >= 768 && !utilityHidden ? 104 : 64;
      setIsSearchBarStuck(sentinel.getBoundingClientRect().bottom <= stickyTop + 1);
    };

    updateStuckState();

    const onScrollOrResize = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        updateStuckState();
        ticking = false;
      });
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    window.addEventListener('ejareh:utility-bar', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('ejareh:utility-bar', onScrollOrResize);
    };
  }, [compactMobile]);
  const selectedAvailableDate = useMemo(
    () => (availableDate ? parseLocalIsoDate(availableDate) : null),
    [availableDate]
  );

  const resetFilters = () => {
    setQuery('');
    setCategoryId('all');
    setCity('همه شهرها');
    setRentalUnit('daily');
    setMaxPrice(MAX_SEARCH_PRICE_SLIDER);
    setMaxDeposit(MAX_SEARCH_DEPOSIT_SLIDER);
    setVerifiedOnly(false);
    setCondition('all');
    setAvailableDate('');
    setDatePickerOpen(false);
    setSortBy('priority');
  };

  // --- Server-side search/filter/sort/pagination ---
  // Results come from GET /api/marketplace with query params; this view no
  // longer downloads (or filters) the whole catalogue client-side.
  const PAGE_SIZE = 24;
  const [results, setResults] = useState<Listing[]>([]);
  const [pageOwners, setPageOwners] = useState<Record<string, OwnerProfile>>({});
  const [total, setTotal] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [fetchFailed, setFetchFailed] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const requestIdRef = useRef(0);
  // Seeded with this mount's initial filters so a restored page (> 1) is
  // fetched as-is instead of being reset to page 1 by the effect below.
  const lastFiltersKeyRef = useRef(
    [
      initialQuery,
      initialCategory,
      initialCity,
      initialRentalUnit,
      initialMaxPrice,
      initialMaxDeposit,
      initialVerifiedOnly,
      initialCondition,
      initialAvailableDate,
      initialSortBy,
    ].join('|')
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchPage = useCallback(
    async (pageToLoad: number) => {
      const requestId = ++requestIdRef.current;
      setLoading(true);
      try {
        const data = await fetchMarketplace({
          q: debouncedQuery.trim() || undefined,
          category: categoryId !== 'all' ? categoryId : undefined,
          city: city !== 'همه شهرها' ? city : undefined,
            maxPrice: maxPrice < MAX_SEARCH_PRICE_SLIDER ? maxPrice : undefined,
          maxDeposit: maxDeposit < MAX_SEARCH_DEPOSIT_SLIDER ? maxDeposit : undefined,
          verifiedOnly: verifiedOnly || undefined,
          condition: condition !== 'all' ? condition : undefined,
          rentalUnit,
          availableDate: availableDate || undefined,
          sort: sortBy,
          page: pageToLoad,
          limit: PAGE_SIZE,
        });
        if (requestId !== requestIdRef.current) return; // stale response
        setResults(data.listings);
        setPageOwners(data.owners);
        setTotal(data.pagination?.total ?? data.listings.length);
        setFetchFailed(false);
      } catch {
        if (requestId !== requestIdRef.current) return;
        setFetchFailed(true);
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    },
    [
      debouncedQuery,
      categoryId,
      city,
      rentalUnit,
      maxPrice,
      maxDeposit,
      verifiedOnly,
      condition,
      availableDate,
      sortBy,
    ]
  );

  const filtersKey = [
    debouncedQuery,
    categoryId,
    city,
    rentalUnit,
    maxPrice,
    maxDeposit,
    verifiedOnly,
    condition,
    availableDate,
    sortBy,
  ].join('|');

  useEffect(() => {
    const filtersChanged = lastFiltersKeyRef.current !== filtersKey;
    if (filtersChanged) {
      lastFiltersKeyRef.current = filtersKey;
      if (currentPage !== 1) {
        setCurrentPage(1);
        return; // the page-change run below fetches page 1
      }
    }
    void fetchPage(currentPage);
  }, [filtersKey, currentPage, fetchPage]);

  // --- Filter snapshot reporting ---------------------------------------------
  // The shell keeps this snapshot so returning from a listing detail
  // («بازگشت به نتایج») restores the exact filters the user had picked —
  // they only change when the user changes them. The debounced query is
  // reported (consistent with the results on screen); the ref below always
  // holds the very latest raw values and is flushed on unmount so edits
  // made within the 250ms debounce window are not lost either.
  const latestFiltersRef = useRef<SearchFiltersSnapshot>({
    query,
    categoryId,
    city,
    rentalUnit,
    maxPrice,
    maxDeposit,
    verifiedOnly,
    condition,
    availableDate,
    sortBy,
    viewMode,
    page: currentPage,
  });
  latestFiltersRef.current = {
    query,
    categoryId,
    city,
    rentalUnit,
    maxPrice,
    maxDeposit,
    verifiedOnly,
    condition,
    availableDate,
    sortBy,
    viewMode,
    page: currentPage,
  };

  const lastReportedRef = useRef<SearchFiltersSnapshot | null>(null);

  useEffect(() => {
    const snapshot: SearchFiltersSnapshot = {
      query: debouncedQuery,
      categoryId,
      city,
      rentalUnit,
      maxPrice,
      maxDeposit,
      verifiedOnly,
      condition,
      availableDate,
      sortBy,
      viewMode,
      page: currentPage,
    };
    lastReportedRef.current = snapshot;
    onFiltersChange?.(snapshot);
  }, [
    debouncedQuery,
    categoryId,
    city,
    rentalUnit,
    maxPrice,
    maxDeposit,
    verifiedOnly,
    condition,
    availableDate,
    sortBy,
    viewMode,
    currentPage,
    onFiltersChange,
  ]);

  useEffect(() => {
    return () => {
      // Flush only edits that were never reported (still inside the debounce
      // window). If everything was already reported, stay silent — this also
      // prevents a stale flush from stomping a fresh external search when
      // the shell remounts this view with new initial filters.
      const latest = latestFiltersRef.current;
      if (!lastReportedRef.current || !isSameSearchFilters(latest, lastReportedRef.current)) {
        onFiltersChange?.(latest);
      }
    };
    // Mount-only flush; the shell callback is stable (ref-based).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const effectiveOwners = { ...owners, ...pageOwners };

  const handleSelect = (id: string) => {
    const item = results.find((r) => r.id === id);
    if (item) onCacheListing?.(item, effectiveOwners[item.ownerId]);
    onSelectListing(id);
  };

  const filterBody = (
    <div className="space-y-6 text-sm">
      <div className="space-y-2">
        <label className="block font-semibold text-xs text-slate-500 dark:text-slate-400">دسته‌بندی</label>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value as CategoryId | 'all')}
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
        >
          <option value="all">همه دسته‌ها</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <label className="block font-semibold text-xs text-slate-500 dark:text-slate-400">شهر</label>
        {/* Same modal and selection as the header city button. */}
        <button
          type="button"
          onClick={() => {
            setRecentCities(readRecentCities());
            setCityDialogOpen(true);
          }}
          aria-label="انتخاب شهر"
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none flex items-center justify-between gap-2 cursor-pointer text-start"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <MapPin className="w-4 h-4 shrink-0 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span className="truncate">{cityButtonLabel(selectedCities)}</span>
          </span>
          <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
        </button>
        {/* Portal to <body>: the filter panel has its own stacking context and
            transforms, which would clip the fixed overlay and let cards show over it. */}
        {cityDialogOpen &&
          createPortal(
            <CityPickerDialog
              appliedCities={selectedCities}
              recentCities={recentCities}
              onClose={() => setCityDialogOpen(false)}
              onApply={(cities) => {
                setCityDialogOpen(false);
                pushRecentCities(cities);
                setCity(formatCityList(cities));
              }}
            />,
            document.body
          )}
      </div>

      <div className="space-y-2">
        <label className="block font-semibold text-xs text-slate-500 dark:text-slate-400">نوع اجاره</label>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
          {[
            { id: 'daily', label: 'روزانه' },
            { id: 'weekly', label: 'هفتگی' },
            { id: 'monthly', label: 'ماهانه' },
          ].map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => setRentalUnit(u.id as RentalUnit)}
              className={`py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                rentalUnit === u.id
                  ? 'bg-white dark:bg-slate-700 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {u.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-500 dark:text-slate-400">حداکثر اجاره روزانه</span>
          <span className="font-bold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
            {maxPrice >= MAX_SEARCH_PRICE_SLIDER ? 'بدون محدودیت' : formatToman(maxPrice)}
          </span>
        </div>
        <input
          type="range"
          min={200_000}
          max={MAX_SEARCH_PRICE_SLIDER}
          step={200_000}
          value={Math.min(maxPrice, MAX_SEARCH_PRICE_SLIDER)}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-[#14B8A6] cursor-pointer"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-500 dark:text-slate-400">حداکثر ودیعه</span>
          <span className="font-bold tabular-nums">
            {maxDeposit >= MAX_SEARCH_DEPOSIT_SLIDER ? 'بدون محدودیت' : formatToman(maxDeposit)}
          </span>
        </div>
        <input
          type="range"
          min={2_000_000}
          max={MAX_SEARCH_DEPOSIT_SLIDER}
          step={1_000_000}
          value={Math.min(maxDeposit, MAX_SEARCH_DEPOSIT_SLIDER)}
          onChange={(e) => setMaxDeposit(Number(e.target.value))}
          className="w-full accent-[#14B8A6] cursor-pointer"
        />
      </div>

      <div className="space-y-2">
        <label className="block font-semibold text-xs text-slate-500 dark:text-slate-400">وضعیت کالا</label>
        <select
          value={condition}
          onChange={(e) => setCondition(e.target.value as ProductCondition | 'all')}
          className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
        >
          <option value="all">همه وضعیت‌ها</option>
          <option value="نو">نو</option>
          <option value="در حد نو">در حد نو</option>
          <option value="کارکرده تمیز">کارکرده تمیز</option>
          <option value="خوب">خوب</option>
        </select>
      </div>

      <div>
        <JalaliDatePicker
          mode="start"
          label="تاریخ شروع مدنظر"
          placeholder="انتخاب تاریخ شمسی"
          hasValue={Boolean(selectedAvailableDate)}
          selectedDate={selectedAvailableDate ?? todayDate}
          rangeStart={selectedAvailableDate ?? todayDate}
          rangeEnd={selectedAvailableDate ?? todayDate}
          minDate={todayDate}
          onSelectDate={(date) => setAvailableDate(toLocalIsoDate(date))}
          onClear={() => setAvailableDate('')}
          open={datePickerOpen}
          onOpenChange={setDatePickerOpen}
        />
      </div>

      <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
        <span className="text-sm font-medium">فقط مالکان تأیید شده</span>
        <input
          type="checkbox"
          checked={verifiedOnly}
          onChange={(e) => setVerifiedOnly(e.target.checked)}
          className="w-4 h-4 accent-[#14B8A6] rounded cursor-pointer"
        />
      </label>

      <button
        type="button"
        onClick={resetFilters}
        className="w-full py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>پاک کردن فیلترها</span>
      </button>
    </div>
  );

  const isForcedDark = concept === 'dark';

  return (
    <div className={`w-full ${compactMobile ? 'pt-1' : 'pt-2 sm:pt-4'}`}>
      {/* Sentinel right above the sticky bar so we know cleanly when it is docked */}
      <div ref={stickySentinelRef} aria-hidden="true" className="h-px w-full" />

      {/* Top Search & Quick Categories — docks under main header on scroll down, below utility bar on scroll up */}
      <div
        className={`w-full sticky z-20 transition-[top,background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none ${
          compactMobile
            ? 'top-0 py-3 border-b border-[#E2E8F0]/80 dark:border-[#1E293B]/80 backdrop-blur-md ' +
              (isForcedDark ? 'bg-[#0B1120]/95' : 'bg-[#F8FAFC]/95 dark:bg-[#0B1120]/95')
            : `search-sticky-bar py-2.5 sm:py-3 border-b ${
                isSearchBarStuck
                  ? isForcedDark
                    ? 'bg-[#0B1120]/95 border-[#1E293B] backdrop-blur-md shadow-xs'
                    : concept === 'classic'
                    ? 'bg-[#F5F5F5]/95 dark:bg-[#0B1120]/95 border-[#E5E7EB] dark:border-[#1E293B] backdrop-blur-md shadow-xs'
                    : 'bg-[#F8FAFC]/95 dark:bg-[#0B1120]/95 border-[#E2E8F0] dark:border-[#1E293B] backdrop-blur-md shadow-xs'
                  : 'bg-transparent border-transparent'
              }`
        }`}
      >
        <div
          className={`max-w-7xl mx-auto ${
            compactMobile ? 'px-4' : 'px-4 sm:px-6 lg:px-8'
          } space-y-3 sm:space-y-3.5`}
        >
          <div className="flex items-center gap-2">
            {/* Search field: one bounded control with the icon inside the field,
                a clear affordance and a teal focus ring so the row reads as a
                single, tappable input on phones. */}
            <div
              role="search"
              className="group flex h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-3 shadow-xs transition-colors focus-within:border-[#0F766E] focus-within:ring-2 focus-within:ring-[#0F766E]/15 dark:border-[#1E293B] dark:bg-[#111827] dark:focus-within:border-[#2DD4BF] dark:focus-within:ring-[#2DD4BF]/20"
            >
              <Search className="h-[18px] w-[18px] shrink-0 text-[#0F766E] dark:text-[#2DD4BF]" />
              <input
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو در آگهی‌ها…"
                aria-label="جستجوی آگهی‌ها"
                className="h-full w-full min-w-0 flex-1 bg-transparent text-sm font-medium text-[#111827] outline-none placeholder:font-normal placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="shrink-0 rounded-full p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label="پاک کردن جستجو"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Filters: same height/radius as the field, label collapses to the
                icon on the narrowest screens so the input keeps its width. */}
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-label="فیلترها"
              className={`${compactMobile ? 'inline-flex' : 'inline-flex lg:hidden'} h-12 shrink-0 items-center justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-3 text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors hover:border-[#14B8A6] sm:px-4 dark:border-[#1E293B] dark:bg-[#111827]`}
            >
              <SlidersHorizontal className="h-4 w-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span className="hidden sm:inline">فیلترها</span>
            </button>
          </div>

          {/* Horizontal Quick Categories */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setCategoryId('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                categoryId === 'all'
                  ? 'bg-[#111827] dark:bg-[#14B8A6] text-white border-transparent'
                  : 'bg-white dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-300'
              }`}
            >
              همه
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  categoryId === cat.id
                    ? 'bg-[#111827] dark:bg-[#14B8A6] text-white border-transparent'
                    : 'bg-white dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6]'
                }`}
              >
                {cat.shortName}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split: Right Filters Sidebar (RTL start) + Results */}
      <div
        className={`max-w-7xl mx-auto ${
          compactMobile ? 'px-4 py-4' : 'px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-8'
        }`}
      >
        <div className={`grid grid-cols-1 ${compactMobile ? '' : 'lg:grid-cols-12'} gap-6 items-start`}>
          {!compactMobile && (
            <aside
              className={`hidden lg:block lg:col-span-3 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sticky search-sidebar-sticky transition-[top] duration-200 ease-out motion-reduce:transition-none ${
                datePickerOpen ? 'z-[25]' : ''
              }`}
            >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-bold inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>فیلترهای پیشرفته</span>
              </h2>
            </div>
            {filterBody}
          </aside>
        )}

        {/* Results area */}
        <div className={`${compactMobile ? '' : 'lg:col-span-9'} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-slate-600 dark:text-slate-400">
              <strong className="text-[#111827] dark:text-white tabular-nums">
                {toPersianDigits(total)}
              </strong>{' '}
              کالا برای اجاره پیدا شد
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="مرتب‌سازی نتایج"
                className="h-9 px-3 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] text-xs font-medium outline-none cursor-pointer"
              >
                {SEARCH_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              {!compactMobile && (
                <div className="hidden sm:inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="نمای شبکه‌ای"
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-white dark:bg-[#111827] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Grid2x2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="نمای فهرستی"
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-white dark:bg-[#111827] text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowSkeletonPreview((v) => !v)}
                className="h-9 px-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-xs text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] cursor-pointer whitespace-nowrap"
                title="مشاهده حالت بارگذاری (اسکلتون)"
              >
                {showSkeletonPreview ? 'نمایش نتایج' : 'حالت بارگذاری'}
              </button>
            </div>
          </div>

          {/* Loading Skeleton state preview */}
          {showSkeletonPreview ? (
            <div className={`grid grid-cols-1 ${compactMobile ? '' : 'sm:grid-cols-2 xl:grid-cols-4'} gap-4`}>
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] overflow-hidden animate-pulse"
                >
                  <div className="aspect-[100/80] bg-slate-200 dark:bg-slate-800" />
                  <div className="p-4 space-y-3">
                    <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-4 w-5/6 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : loading && results.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-12 text-center space-y-4">
              <div className="w-14 h-14 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#0F766E] animate-spin mx-auto" />
              <p className="text-sm text-slate-500 dark:text-slate-400">در حال بارگذاری آگهی‌ها…</p>
            </div>
          ) : fetchFailed && results.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-12 text-center space-y-4">
              <h3 className="text-lg font-bold">دریافت نتایج با خطا مواجه شد</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                اتصال به سرور برقرار نشد. لطفاً دوباره تلاش کنید.
              </p>
              <button
                type="button"
                onClick={() => void fetchPage(currentPage)}
                className="px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold cursor-pointer"
              >
                تلاش دوباره
              </button>
            </div>
          ) : results.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-12 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
                <Search className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold">
                {sortBy === 'urgent'
                  ? 'آگهی فوری فعالی در این فیلتر وجود ندارد'
                  : sortBy === 'pelle'
                  ? 'آگهی پله فعالی در این فیلتر وجود ندارد'
                  : sortBy === 'ladder'
                  ? 'آگهی نردبان‌شده‌ای در این فیلتر وجود ندارد'
                  : 'موردی با فیلترهای انتخابی پیدا نشد'}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {sortBy === 'urgent' || sortBy === 'pelle' || sortBy === 'ladder'
                  ? 'می‌توانید حالت مرتب‌سازی را به «پیش‌فرض» برگردانید تا همه آگهی‌های موجود نمایش داده شوند.'
                  : 'فیلتر قیمت، شهر یا دسته‌بندی را کمی آزادتر کنید تا آگهی‌های بیشتری نمایش داده شود.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {(sortBy === 'urgent' || sortBy === 'pelle' || sortBy === 'ladder') && (
                  <button
                    type="button"
                    onClick={() => setSortBy('priority')}
                    className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-sm font-semibold cursor-pointer"
                  >
                    نمایش همه آگهی‌ها
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                    sortBy === 'urgent' || sortBy === 'pelle' || sortBy === 'ladder'
                      ? 'border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] hover:border-[#14B8A6]'
                      : 'bg-[#0F766E] hover:bg-[#0D625B] text-white'
                  }`}
                >
                  بازنشانی همه فیلترها
                </button>
              </div>
            </div>
          ) : compactMobile ? (
            <div className={`space-y-3 ${loading ? 'opacity-60 pointer-events-none' : ''}`}>
              {results.map((item) => (
                <ListingCard
                  key={item.id}
                  listing={item}
                  owner={effectiveOwners[item.ownerId]}
                  isFavorite={favorites.includes(item.id)}
                  onToggleFavorite={onToggleFavorite}
                  onSelect={handleSelect}
                  layout="mobile-horizontal"
                  concept={concept}
                />
              ))}
            </div>
          ) : viewMode === 'list' ? (
            <div className={`space-y-4 ${loading ? 'opacity-60 pointer-events-none' : ''}`}>
              {results.map((item) => (
                <ListingCard
                  key={item.id}
                  listing={item}
                  owner={effectiveOwners[item.ownerId]}
                  isFavorite={favorites.includes(item.id)}
                  onToggleFavorite={onToggleFavorite}
                  onSelect={handleSelect}
                  layout="list"
                  concept={concept}
                />
              ))}
            </div>
          ) : (
            <div className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 ${loading ? 'opacity-60 pointer-events-none' : ''}`}>
              {results.map((item) => (
                <ListingCard
                  key={item.id}
                  listing={item}
                  owner={effectiveOwners[item.ownerId]}
                  isFavorite={favorites.includes(item.id)}
                  onToggleFavorite={onToggleFavorite}
                  onSelect={handleSelect}
                  concept={concept}
                  compact
                />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={currentPage <= 1 || loading}
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
                صفحه قبلی
              </button>
              <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">
                صفحه {toPersianDigits(currentPage)} از {toPersianDigits(totalPages)}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages || loading}
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                صفحه بعدی
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* Mobile Bottom Sheet Filter Drawer */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end justify-center">
          <div className="w-full max-w-lg max-h-[85vh] rounded-t-3xl bg-white dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <SlidersHorizontal className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>فیلترهای جستجو</span>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                aria-label="بستن فیلترها"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{filterBody}</div>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-sm font-bold cursor-pointer"
              >
                نمایش {toPersianDigits(total)} نتیجه
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
