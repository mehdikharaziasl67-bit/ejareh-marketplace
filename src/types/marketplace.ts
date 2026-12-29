export type DesignConcept = 'classic' | 'dark' | 'hybrid';

export type AppView =
  | 'home'
  | 'search'
  | 'detail'
  | 'wizard'
  | 'dashboard'
  | 'messages'
  | 'safety'
  | 'guides'
  | 'terms'
  | 'privacy'
  | 'contact'
  | 'concepts'
  | 'admin';

export type UserRole = 'renter' | 'owner';

export type RentalUnit = 'daily' | 'weekly' | 'monthly';

export type ProductCondition = 'نو' | 'در حد نو' | 'کارکرده تمیز' | 'خوب';

export type CategoryId =
  | 'real-estate'
  | 'vehicles'
  | 'electronics'
  | 'cameras'
  | 'tools'
  | 'home-appliances'
  | 'sports'
  | 'events'
  | 'office'
  | 'other';

export type SearchSortKey =
  | 'priority'
  | 'urgent'
  | 'pelle'
  | 'ladder'
  | 'newest'
  | 'cheapest'
  | 'popular'
  | 'highest-rated';

export const SEARCH_SORT_KEYS: readonly SearchSortKey[] = [
  'priority',
  'urgent',
  'pelle',
  'ladder',
  'newest',
  'cheapest',
  'popular',
  'highest-rated',
] as const;

export const SEARCH_SORT_OPTIONS: readonly { value: SearchSortKey; label: string }[] = [
  { value: 'priority', label: 'پیش‌فرض (فوری، پله، نردبان)' },
  { value: 'urgent', label: 'فوری' },
  { value: 'pelle', label: 'پله' },
  { value: 'ladder', label: 'نردبان‌شده' },
  { value: 'newest', label: 'جدیدترین' },
  { value: 'cheapest', label: 'ارزان‌ترین' },
  { value: 'popular', label: 'محبوب‌ترین' },
  { value: 'highest-rated', label: 'بیشترین امتیاز' },
] as const;

/**
 * Full filter state of the search-results view. The app shells keep a copy
 * of this snapshot and hand it back as the view's initial filters, so
 * returning from a listing detail («بازگشت به نتایج») restores exactly the
 * filters the user had picked — they only change when the user changes
 * them (or starts a fresh search from Home / a shared URL).
 */
export interface SearchFiltersSnapshot {
  query: string;
  categoryId: CategoryId | 'all';
  city: string;
  rentalUnit: RentalUnit;
  maxPrice: number;
  maxDeposit: number;
  verifiedOnly: boolean;
  condition: ProductCondition | 'all';
  availableDate: string;
  sortBy: SearchSortKey;
  viewMode: 'grid' | 'list';
  page: number;
}

export function isSameSearchFilters(
  a: SearchFiltersSnapshot,
  b: SearchFiltersSnapshot
): boolean {
  return (
    a.query === b.query &&
    a.categoryId === b.categoryId &&
    a.city === b.city &&
    a.rentalUnit === b.rentalUnit &&
    a.maxPrice === b.maxPrice &&
    a.maxDeposit === b.maxDeposit &&
    a.verifiedOnly === b.verifiedOnly &&
    a.condition === b.condition &&
    a.availableDate === b.availableDate &&
    a.sortBy === b.sortBy &&
    a.viewMode === b.viewMode &&
    a.page === b.page
  );
}

/** Slider ceiling constants — when at or above ceiling, no cap is sent to the API. */
export const MAX_SEARCH_PRICE_SLIDER = 20_000_000;
export const MAX_SEARCH_DEPOSIT_SLIDER = 100_000_000;

/** Advanced filter defaults, reset whenever a fresh search is started. */
export const DEFAULT_ADVANCED_SEARCH_FILTERS: Omit<
  SearchFiltersSnapshot,
  'query' | 'categoryId' | 'city'
> = {
  rentalUnit: 'daily',
  maxPrice: MAX_SEARCH_PRICE_SLIDER,
  maxDeposit: MAX_SEARCH_DEPOSIT_SLIDER,
  verifiedOnly: false,
  condition: 'all',
  availableDate: '',
  sortBy: 'priority',
  viewMode: 'grid',
  page: 1,
};

export interface Category {
  id: CategoryId;
  name: string;
  shortName: string;
  count: number;
  iconName: string;
}

export interface OwnerProfile {
  id: string;
  name: string;
  avatarInitials: string;
  avatarBg: string;
  city: string;
  memberSince: string;
  rating: number;
  reviewCount: number;
  responseTime: string;
  verified: boolean;
  // kycStatus / isBlacklisted are intentionally absent: they are admin-only
  // fields and must never be exposed in the public marketplace payload.
  renterRating?: number;
  renterReviewCount?: number;
  identityVerifiedAt?: string;
  activeListingsCount: number;
  completedRentals: number;
  online?: boolean;
}

export interface SpecItem {
  label: string;
  value: string;
}

export interface ReviewItem {
  id: string;
  authorName: string;
  authorInitials: string;
  rating: number;
  date: string;
  comment: string;
  verifiedRental: boolean;
}

export interface Listing {
  id: string;
  title: string;
  categoryId: CategoryId;
  city: string;
  neighborhood: string;
  latitude?: number;
  longitude?: number;
  priceDaily: number;
  priceWeekly?: number;
  priceMonthly?: number;
  deposit: number;
  minDays: number;
  maxDays: number;
  condition: ProductCondition;
  brand?: string;
  model?: string;
  description: string;
  specs: SpecItem[];
  rules: string[];
  deliveryAvailable: boolean;
  pickupAvailable: boolean;
  images: string[];
  hasVideo?: boolean;
  artType?:
    | 'vehicle'
    | 'speaker'
    | 'tent'
    | 'projector'
    | 'espresso'
    | 'camera'
    | 'villa'
    | 'bike'
    | 'drill'
    | 'laptop';
  ownerId: string;
  rating: number;
  reviewCount: number;
  postedAgo: string;
  featured?: boolean;
  recommended?: boolean;
  isNew?: boolean;
  unavailableDays?: number[]; // day indices relative to today (0..30)
  reviews: ReviewItem[];
  photoCount: number;
  /** Present on light list payloads: fetch the full detail record before showing the gallery. */
  light?: boolean;
  cancellationPolicy: string;
  requiredDocs: string;
  // 5-Layer Safety terms
  guaranteeType?: string;
  lateFeeMultiplier?: number;
  itemDeclaredValue?: number;
  // Monetization / Divar promotion fields
  status?: 'active' | 'draft' | 'paused' | 'pending_payment' | 'pending_review' | 'rejected' | 'expired';
  isUrgent?: boolean;
  isPelle?: boolean;
  pelleUntil?: string;
  ladderCount?: number;
  ownerEditCount?: number;
  editsRemaining?: number | null;
  ladderedAt?: string;
  expiresAt?: string;
  listingFeeAmount?: number;
  paymentStatus?: 'paid' | 'pending_payment' | 'waived';
  rejectionReason?: string;
  reviewedAt?: string;
}

export interface RentalRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage: string;
  startDateLabel: string;
  endDateLabel: string;
  days: number;
  rentalFee: number;
  deposit: number;
  totalEstimated: number;
  status: 'در انتظار تایید' | 'تایید شده' | 'در حال اجاره' | 'پایان‌یافته' | 'لغو شده';
  roleView: 'renter' | 'owner';
  counterpartyName: string;
  createdAt: string;
  isPrototypeSubmission?: boolean;
  // 5-Layer Safety fields
  contractCode?: string;
  guaranteeNote?: string;
  lateFeePerDay?: number;
  handoverPhotos?: string[];
  handoverNote?: string;
  handoverConfirmedByOwner?: boolean;
  handoverConfirmedByRenter?: boolean;
  handoverConfirmedAt?: string;
  returnPhotos?: string[];
  returnNote?: string;
  returnConfirmedByOwner?: boolean;
  returnConfirmedByRenter?: boolean;
  returnConfirmedAt?: string;
  extensionRequestedDays?: number;
  extensionStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  reminderSent?: boolean;
  renterReviewed?: boolean;
  counterpartyVerified?: boolean;
  counterpartyRenterRating?: number;
  counterpartyRenterReviewCount?: number;
  // Monthly approval quota & commission fields
  approvedAt?: string;
  commissionAmount?: number;
  commissionStatus?: 'none' | 'pending_payment' | 'paid' | 'waived';
  commissionOrderCode?: string;
  monthlyApprovedCount?: number;
  freeMonthlyApprovedLimit?: number;
  commissionPercent?: number;
  /** Owner commission percent actually applied for this rental (snapshot). */
  appliedCommissionPercent?: number;
  /** Optional renter-side share (default 0% = free) shown in the invoice breakdown. */
  renterCommissionAmount?: number;
  renterCommissionPercent?: number;
}

export interface MessageItem {
  id: string;
  sender: 'me' | 'other';
  text?: string;
  imageUrl?: string;
  timestamp: string;
  isRentalShortcut?: boolean;
  rentalSummary?: string;
  isRead?: boolean;
}

export interface MessageThread {
  id: string;
  listingId: string;
  listingTitle: string;
  listingPriceDaily: number;
  listingImage: string;
  listingArtType?: Listing['artType'];
  otherOwnerId: string;
  otherName: string;
  otherInitials: string;
  otherVerified: boolean;
  otherOnline: boolean;
  unreadCount: number;
  lastMessageAt: string;
  messages: MessageItem[];
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timeAgo: string;
  createdAt?: string;
  read: boolean;
  type: 'request' | 'message' | 'system' | 'safety' | 'payment' | 'security';
}

export interface ListingDraft {
  categoryId: CategoryId | '';
  title: string;
  description: string;
  brand: string;
  model: string;
  condition: ProductCondition;
  specs: SpecItem[];
  images: string[];
  hasVideo: boolean;
  priceDaily: string;
  priceWeekly: string;
  priceMonthly: string;
  priceYearly?: string;
  realEstateType?: 'short_stay' | 'long_term';
  deposit: string;
  minDays: string;
  maxDays: string;
  discountPercent: string;
  city: string;
  neighborhood: string;
  address: string;
  latitude?: number;
  longitude?: number;
  mapPoint: { x: number; y: number };
  deliveryAvailable: boolean;
  pickupAvailable: boolean;
  requiredDocs: string;
  securityNotes: string;
  cancellationPolicy: string;
  specialConditions: string;
  guaranteeType?: string;
  lateFeeMultiplier?: string;
  itemDeclaredValue?: string;
}

export interface MonetizationSettings {
  itemListingFee: number;
  shortStayListingFee: number;
  longTermListingFee: number;
  ladderFee: number;
  pelleFee?: number;
  pelleDays?: number;
  urgentFee: number;
  renewFee: number;
  proPackagePrice: number;
  agencyPackagePrice: number;
  proPackageListings?: number;
  agencyPackageListings?: number;
  listingValidityDays: number;
  reminderDaysBeforeExpiry?: number;
  smsNotificationsEnabled?: boolean;
  welcomeCreditAmount?: number;
  firstListingFree: boolean;
  freeListingDays?: number;
  freeListingMaxCount?: number;
  freePelleDays?: number;
  freePellePerListingCount?: number;
  freeLadderDays?: number;
  freeLadderCount?: number;
  freeUrgentDays?: number;
  freeUrgentCount?: number;
  freeRenewDays?: number;
  freeRenewCount?: number;
  freeApprovedRentalsPerMonth?: number;
  rentalCommissionPercent?: number;
  /** Optional renter-side share percent (default 0 = free for renters). */
  renterCommissionPercent?: number;
  /** Discounted owner percent for active Pro plan holders (null = standard). */
  proCommissionPercent?: number | null;
  /** Discounted owner percent for active Agency plan holders (null = standard). */
  agencyCommissionPercent?: number | null;
  requirePaymentBeforePublish: boolean;
  requireAdminApproval?: boolean;
  autoApproveVerifiedUsers?: boolean;
  autoPauseReportThreshold?: number;
  bannedKeywords?: string;
  gatewayMode: 'manual' | 'zarinpal' | 'zibal';
  manualCardNumber: string;
  manualAccountOwner: string;
  configuredGateways?: { zarinpal: boolean; zibal: boolean };
}

/** Per-listing owner statistics (dashboard «آمار آگهی‌ها» tab). */
export interface MyListingStatsItem {
  id: string;
  title: string;
  status: string;
  image: string;
  viewsTotal: number;
  viewsLast7Days: number;
  dailySeries: { date: string; count: number }[];
  requestsCount: number;
  favoritesCount: number;
  avgRating: number;
  reviewCount: number;
  conversionRate: number;
  expiresAt?: string;
}

export interface IncomeTrendBucket {
  /** Jalali year-month key, e.g. "1404-02". */
  key: string;
  label: string;
  amount: number;
  requests: number;
}

export interface MyIncomeTrend {
  series: IncomeTrendBucket[];
  totalAllTime: number;
  thisMonthAmount: number;
  previousMonthAmount: number;
  /** Month-over-month change in percent; null when previous month is 0. */
  growthPercent: number | null;
  months: number;
}

export interface MyListingStatsPayload {
  listings: MyListingStatsItem[];
  income: MyIncomeTrend;
}

export interface UserSessionItem {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  deviceLabel: string;
  createdAt: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

export interface PaymentOrder {
  id: string;
  orderCode: string;
  userId?: string;
  userName?: string;
  userPhone?: string;
  userIsBlacklisted?: boolean;
  userBlacklistReason?: string;
  listingId?: string;
  listingTitle?: string;
  orderType: 'listing_fee' | 'ladder' | 'pelle' | 'urgent' | 'renew' | 'package_pro' | 'package_agency' | 'rental_commission' | 'wallet_topup';
  amount: number;
  discountAmount?: number;
  couponCode?: string;
  status: 'pending' | 'awaiting_review' | 'paid' | 'rejected' | 'waived';
  paymentMethod: 'manual_card' | 'free_quota' | 'gateway_pending' | 'admin_waived' | 'wallet';
  trackingRef?: string;
  payerCardLast4?: string;
  payerName?: string;
  receiptImageUrl?: string;
  trackingAttempts?: number;
  userRejectedOrdersCount?: number;
  adminNote?: string;
  paidAt?: string;
  paidAtIso?: string;
  createdAt: string;
  createdAtIso?: string;
}

export interface DiscountCodeItem {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount?: number;
  appliesTo: string;
  usageLimit?: number | null;
  usedCount?: number;
  perUserLimit?: number;
  expiresAt?: string | null;
  isActive?: boolean;
  isPublicPromo?: boolean;
}

export interface SmsLogItem {
  id: string;
  userName: string;
  listingTitle?: string;
  phone: string;
  eventType: string;
  message: string;
  status: 'sent' | 'failed' | 'queued_not_configured';
  providerDetail?: string;
  createdAt: string;
}

export interface SiteCmsSettings {
  heroTitle: string;
  heroSubtitle: string;
  announcementText: string;
  announcementEnabled: boolean;
  supportEmail: string;
  supportPhone: string;
  supportHours: string;
  footerAbout: string;
  updatedAt?: string;
}

export interface SiteRule {
  id: string;
  section: 'terms' | 'privacy' | 'safety';
  title: string;
  body: string;
  sortOrder: number;
  isActive: boolean;
}

export interface SiteGuide {
  id?: string;
  slug: string;
  title: string;
  categoryLabel: string;
  readTime: string;
  summary: string;
  searchCategoryId?: string;
  sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
  published?: boolean;
  updatedAt?: string;
}

export interface SiteCmsPayload {
  settings: SiteCmsSettings;
  rules: SiteRule[];
  guides: SiteGuide[];
}

export interface BlacklistEntry {
  id: string;
  phone?: string;
  nationalCode?: string;
  reason: string;
  createdAt: string;
}
