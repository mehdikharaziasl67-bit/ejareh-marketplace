import { auth, authFetch } from './firebase.ts';
import type {
  BlacklistEntry,
  Category,
  DiscountCodeItem,
  Listing,
  MessageThread,
  MonetizationSettings,
  MyListingStatsPayload,
  UserSessionItem,
  NotificationItem,
  OwnerProfile,
  PaymentOrder,
  RentalRequest,
  SiteCmsPayload,
  SiteCmsSettings,
  SiteGuide,
  SiteRule,
  SmsLogItem,
} from '../types/marketplace.ts';

const CSRF_HEADER_NAME = 'X-Requested-With';
const CSRF_HEADER_VALUE = 'Ejareh-Web';

const API_TIMEOUT_MS = 30_000;
// Local development: the first request also pays the framework's
// cold-compile time (Turbopack/Vite on a slow disk can exceed 30s while
// several routes compile back-to-back), which aborted the initial
// marketplace load with a spurious "slow connection" error. Production
// bundles have NODE_ENV replaced at build time and keep the strict 30s.
const API_TIMEOUT_DEV_MS = 90_000;
const DEFAULT_API_TIMEOUT_MS =
  process.env.NODE_ENV === 'development' ? API_TIMEOUT_DEV_MS : API_TIMEOUT_MS;

/**AbortSignal with a timeout, forwarding any caller-provided abort. */
function createTimeoutSignal(callerSignal: AbortSignal | null | undefined, timeoutMs = DEFAULT_API_TIMEOUT_MS) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort(callerSignal.reason);
    else callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }
  return {
    signal: controller.signal,
    get timedOut() {
      return timedOut;
    },
    cleanup() {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    },
  };
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = DEFAULT_API_TIMEOUT_MS
): Promise<Response> {
  const timeout = createTimeoutSignal(init.signal, timeoutMs);
  try {
    return await fetch(input, { ...init, signal: timeout.signal });
  } catch (err) {
    if (timeout.timedOut) {
      throw new Error('اتصال به سرور کند است؛ لطفاً دوباره تلاش کنید.');
    }
    throw err;
  } finally {
    timeout.cleanup();
  }
}

async function smartAuthFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE);
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  // If signed in with Firebase Auth (Google), use its verified Bearer ID token
  if (auth.currentUser) {
    const timeout = createTimeoutSignal(options.signal);
    try {
      return await authFetch(url, { ...options, headers, signal: timeout.signal });
    } catch (err) {
      if (timeout.timedOut) {
        throw new Error('اتصال به سرور کند است؛ لطفاً دوباره تلاش کنید.');
      }
      throw err;
    } finally {
      timeout.cleanup();
    }
  }

  // Otherwise rely on the 14-day HttpOnly session cookie
  return fetchWithTimeout(url, { ...options, credentials: 'include', headers });
}

export interface MarketplacePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface MarketplacePayload {
  categories: Category[];
  owners: Record<string, OwnerProfile>;
  listings: Listing[];
  showcase: {
    favorites: string[];
    requests: RentalRequest[];
    notifications: NotificationItem[];
    conversations: MessageThread[];
  };
  pagination?: MarketplacePagination;
}

export interface MarketplaceQuery {
  q?: string;
  category?: string;
  city?: string;
  maxPrice?: number;
  maxDeposit?: number;
  verifiedOnly?: boolean;
  condition?: string;
  rentalUnit?: string;
  availableDate?: string;
  sort?: import('../types/marketplace').SearchSortKey;
  page?: number;
  limit?: number;
  ids?: string;
  ownerId?: string;
  excludeId?: string;
  showcase?: boolean;
}

export interface ListingDetailPayload {
  listing: Listing;
  similarListings: Listing[];
  owners: Record<string, OwnerProfile>;
}

export interface UserBootstrapPayload {
  user: {
    id: string;
    uid: string;
    email: string;
    phone?: string;
    fullName: string;
    avatarInitials: string;
    city: string;
    role: 'renter' | 'owner';
    verified: boolean;
    isAdmin?: boolean;
    kycStatus?: 'unverified' | 'pending' | 'verified' | 'rejected';
    isBlacklisted?: boolean;
    renterRating?: number;
    renterReviewCount?: number;
    monetizationPlan?: 'free' | 'pro' | 'agency';
    adCreditBalance?: number;
    smsOptIn?: boolean;
  };
  favorites: string[];
  requests: RentalRequest[];
  notifications: NotificationItem[];
  conversations: MessageThread[];
}

export interface OtpRequestResponse {
  ok: boolean;
  phone: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

export interface OtpVerifyResponse {
  user: UserBootstrapPayload['user'];
}

export async function apiRequestOtp(phone: string): Promise<OtpRequestResponse> {
  const res = await fetchWithTimeout('/api/auth/otp/request', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    },
    body: JSON.stringify({ phone }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'ارسال کد تایید انجام نشد.');
  }
  return data;
}

export async function apiVerifyOtp(phone: string, code: string): Promise<OtpVerifyResponse> {
  const res = await fetchWithTimeout('/api/auth/otp/verify', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    },
    body: JSON.stringify({ phone, code }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'کد تایید نامعتبر است.');
  }
  return data;
}

export async function apiLogout(): Promise<void> {
  await fetchWithTimeout('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
  });
}

export async function apiLogoutAll(): Promise<void> {
  const res = await smartAuthFetch('/api/auth/logout-all', { method: 'POST' });
  if (!res.ok) {
    throw new Error('خروج از همه دستگاه‌ها ناموفق بود.');
  }
}

export async function fetchMarketplace(params: MarketplaceQuery = {}): Promise<MarketplacePayload> {
  const query = new URLSearchParams();
  const setIfPresent = (key: string, value: string | number | boolean | undefined) => {
    if (value !== undefined && value !== '') query.set(key, String(value));
  };
  setIfPresent('q', params.q?.trim() || undefined);
  setIfPresent('category', params.category);
  setIfPresent('city', params.city);
  setIfPresent('maxPrice', params.maxPrice);
  setIfPresent('maxDeposit', params.maxDeposit);
  if (params.verifiedOnly) query.set('verifiedOnly', '1');
  setIfPresent('condition', params.condition);
  setIfPresent('rentalUnit', params.rentalUnit);
  setIfPresent('availableDate', params.availableDate);
  setIfPresent('sort', params.sort);
  setIfPresent('page', params.page);
  setIfPresent('limit', params.limit);
  // Web lists only ever render card covers: ask for light payloads (first
  // image only). The detail view upgrades light cache entries via
  // fetchListingDetail (see App.tsx).
  query.set('light', '1');
  setIfPresent('ids', params.ids);
  setIfPresent('ownerId', params.ownerId);
  setIfPresent('excludeId', params.excludeId);
  if (params.showcase) query.set('showcase', '1');

  const queryString = query.toString();
  const res = await fetchWithTimeout(`/api/marketplace${queryString ? `?${queryString}` : ''}`);
  if (!res.ok) {
    throw new Error('دریافت لیست کالاها از سرور ناموفق بود.');
  }
  return res.json();
}

export async function fetchListingDetail(id: string): Promise<ListingDetailPayload> {
  const res = await fetchWithTimeout(`/api/listings/${encodeURIComponent(id)}`);
  if (!res.ok) {
    throw new Error('دریافت اطلاعات آگهی از سرور ناموفق بود.');
  }
  return res.json();
}

export async function fetchExistingCookieSession(): Promise<UserBootstrapPayload | null> {
  try {
    const res = await fetchWithTimeout('/api/me', {
      credentials: 'include',
      headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function fetchCurrentUserData(): Promise<UserBootstrapPayload> {
  const res = await smartAuthFetch('/api/me');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'خطا در دریافت اطلاعات حساب کاربری');
  }
  return res.json();
}

export async function apiUpdateProfile(payload: {
  fullName?: string;
  email?: string;
  city?: string;
  role?: 'renter' | 'owner';
  smsOptIn?: boolean;
}): Promise<{ user: UserBootstrapPayload['user'] }> {
  const res = await smartAuthFetch('/api/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'ذخیره اطلاعات پروفایل ناموفق بود.');
  }
  return data;
}

export async function apiToggleFavorite(listingId: string): Promise<{ favorited: boolean }> {
  const res = await smartAuthFetch('/api/favorites/toggle', {
    method: 'POST',
    body: JSON.stringify({ listingId: Number(listingId) }),
  });
  if (!res.ok) throw new Error('تغییر وضعیت نشان‌شده ناموفق بود.');
  return res.json();
}

export async function apiCreateListing(payload: Record<string, unknown>) {
  const res = await smartAuthFetch('/api/listings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'ثبت آگهی ناموفق بود.');
  }
  return res.json();
}

export async function apiUpdateListing(
  listingId: string,
  payload: {
    title?: string;
    description?: string;
    priceDaily?: number;
    deposit?: number;
    city?: string;
    neighborhood?: string;
    status?: 'active' | 'paused';
  }
) {
  const res = await smartAuthFetch(`/api/listings/${listingId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'ویرایش آگهی ناموفق بود.');
  }
  return res.json();
}

export async function apiDeleteListing(listingId: string) {
  const res = await smartAuthFetch(`/api/listings/${listingId}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'حذف آگهی ناموفق بود.');
  }
  return res.json();
}

export async function apiCreateReview(listingId: string, rating: number, comment: string) {
  const res = await smartAuthFetch(`/api/listings/${listingId}/reviews`, {
    method: 'POST',
    body: JSON.stringify({ rating, comment }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'ثبت نظر ناموفق بود.');
  }
  return data as {
    review: {
      id: string;
      authorName: string;
      authorInitials: string;
      rating: number;
      date: string;
      comment: string;
      verifiedRental: boolean;
    };
    rating: number;
    reviewCount: number;
  };
}

export async function apiCreateRentalRequest(payload: {
  listingId: string;
  startDateLabel: string;
  endDateLabel: string;
  days: number;
  notes?: string;
}) {
  const res = await smartAuthFetch('/api/requests', {
    method: 'POST',
    body: JSON.stringify({ ...payload, listingId: Number(payload.listingId) }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'ثبت درخواست اجاره ناموفق بود.');
  }
  return res.json();
}

export class RentalCommissionPaymentError extends Error {
  readonly orderId: string;
  readonly orderCode: string;
  readonly commissionAmount: number;
  readonly commissionPercent: number;
  readonly monthlyApprovedCount: number;
  readonly freeMonthlyLimit: number;

  constructor(payload: {
    message: string;
    orderId: string;
    orderCode: string;
    commissionAmount: number;
    commissionPercent: number;
    monthlyApprovedCount: number;
    freeMonthlyLimit: number;
  }) {
    super(payload.message);
    this.name = 'RentalCommissionPaymentError';
    this.orderId = payload.orderId;
    this.orderCode = payload.orderCode;
    this.commissionAmount = payload.commissionAmount;
    this.commissionPercent = payload.commissionPercent;
    this.monthlyApprovedCount = payload.monthlyApprovedCount;
    this.freeMonthlyLimit = payload.freeMonthlyLimit;
  }
}

export async function apiUpdateRequestStatus(requestId: string, status: RentalRequest['status']) {
  const res = await smartAuthFetch(`/api/requests/${requestId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  if (res.status === 402) {
    const err = await res.json().catch(() => ({}));
    if (err.requiresCommissionPayment && err.orderCode) {
      throw new RentalCommissionPaymentError({
        message: err.error || 'برای تأیید این درخواست ابتدا باید کارمزد سایت پرداخت شود.',
        orderId: String(err.orderId ?? ''),
        orderCode: String(err.orderCode),
        commissionAmount: Number(err.commissionAmount ?? 0),
        commissionPercent: Number(err.commissionPercent ?? 5),
        monthlyApprovedCount: Number(err.monthlyApprovedCount ?? 0),
        freeMonthlyLimit: Number(err.freeMonthlyLimit ?? 5),
      });
    }
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'تغییر وضعیت درخواست ناموفق بود.');
  }
  return res.json();
}

export async function apiOpenConversation(listingId: string) {
  const res = await smartAuthFetch('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ listingId: Number(listingId) }),
  });
  if (!res.ok) throw new Error('ایجاد گفتگو ناموفق بود.');
  return res.json();
}

export async function apiSendMessage(
  conversationId: string,
  payload: { text?: string; imageUrl?: string; isRentalShortcut?: boolean }
) {
  const res = await smartAuthFetch(`/api/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('ارسال پیام ناموفق بود.');
  return res.json();
}

export async function apiMarkConversationRead(conversationId: string): Promise<void> {
  const res = await smartAuthFetch(`/api/conversations/${conversationId}/read`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('ثبت خواندن پیام‌ها ناموفق بود.');
}

export interface UserSafetyReport {
  id: string;
  reportType: 'listing' | 'user' | 'dispute';
  targetRef?: string;
  description: string;
  status: 'open' | 'reviewing' | 'resolved';
  createdAt: string;
}

export async function apiSubmitSafetyReport(payload: {
  reportType: 'listing' | 'user' | 'dispute';
  targetRef?: string;
  description: string;
}) {
  const res = await smartAuthFetch('/api/safety-reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'ثبت گزارش ناموفق بود.');
  }
  return res.json();
}

export async function apiFetchMyReports(): Promise<UserSafetyReport[]> {
  const res = await smartAuthFetch('/api/me/reports');
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.reports) ? data.reports : [];
}

export async function apiMarkNotificationsRead() {
  const res = await smartAuthFetch('/api/notifications/read-all', { method: 'POST' });
  if (!res.ok) throw new Error('بروزرسانی اعلان‌ها ناموفق بود.');
}

export async function apiMarkNotificationRead(notificationId: string) {
  const res = await smartAuthFetch(`/api/notifications/${notificationId}/read`, {
    method: 'PATCH',
  });
  if (!res.ok) throw new Error('ثبت خوانده‌شدن اعلان ناموفق بود.');
}

// Public monetization tariffs
export async function apiFetchMonetizationSettings(): Promise<MonetizationSettings> {
  const res = await fetchWithTimeout('/api/monetization/settings');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'دریافت تعرفه‌ها ناموفق بود.');
  return data.settings;
}

// Layer 1: KYC submission
export async function apiSubmitKyc(payload: {
  fullName: string;
  nationalCode: string;
  bankCardLast4: string;
}) {
  const res = await smartAuthFetch('/api/me/kyc', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ثبت احراز هویت ناموفق بود.');
  return data;
}

// Layer 2: Digital handover & return evidence
export async function apiSubmitHandover(
  requestId: string,
  phase: 'handover' | 'return',
  payload: { photos: string[]; note: string; confirm: boolean }
) {
  const res = await smartAuthFetch(`/api/requests/${requestId}/${phase}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ثبت صورت‌جلسه ناموفق بود.');
  return data;
}

// Layer 4: Extensions & return reminders
export async function apiRequestExtension(
  requestId: string,
  payload: { action: 'request' | 'approve' | 'reject'; extraDays?: number }
) {
  const res = await smartAuthFetch(`/api/requests/${requestId}/extension`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ثبت درخواست تمدید ناموفق بود.');
  return data;
}

export async function apiSendReturnReminder(requestId: string) {
  const res = await smartAuthFetch(`/api/requests/${requestId}/reminder`, {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ارسال یادآوری ناموفق بود.');
  return data;
}

// Layer 5: Two-way renter rating
export async function apiCreateRenterReview(
  requestId: string,
  payload: { rating: number; onTimeReturn: boolean; itemConditionOk: boolean; comment: string }
) {
  const res = await smartAuthFetch(`/api/requests/${requestId}/renter-review`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ثبت امتیاز اجاره‌گیرنده ناموفق بود.');
  return data;
}

// User billing & Divar promotion orders
export interface UserBillingPayload {
  monetizationPlan: 'free' | 'pro' | 'agency';
  adCreditBalance: number;
  walletBalance: number;
  freeListingEligible?: boolean;
  freeListingUntil?: string | null;
  freeListingRemaining?: number | null;
  freePelleWindowActive?: boolean;
  freePelleUserRemaining?: number;
  freePelleUsedCount?: number;
  freePelleUntil?: string | null;
  kycStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  nationalCodeMasked: string | null;
  bankCardLast4: string | null;
  renterRating: number;
  renterReviewCount: number;
  isBlacklisted: boolean;
  orders: PaymentOrder[];
  listingsMeta: {
    id: string;
    title: string;
    description?: string;
    city?: string;
    neighborhood?: string;
    priceDaily?: number;
    deposit?: number;
    status: string;
    paymentStatus: string;
    isUrgent: boolean;
    isPelle?: boolean;
    pelleUntil?: string;
    canPromoteActive?: boolean;
    freePelleAvailable?: boolean;
    freePelleRemaining?: number;
    freeLadderRemaining?: number;
    freeUrgentRemaining?: number;
    freeRenewRemaining?: number;
    ownerEditCount?: number;
    editsRemaining?: number | null; // null = unlimited while listing is pre-publish
    ladderCount?: number;
    ladderedAt?: string;
    expiresAt?: string;
    listingFeeAmount: number;
    rejectionReason?: string;
    reviewedAt?: string;
  }[];
  smsOptIn?: boolean;
}

export async function apiFetchMyBilling(): Promise<UserBillingPayload> {
  const res = await smartAuthFetch('/api/me/billing');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'دریافت سوابق مالی ناموفق بود.');
  return data;
}

/** Record a listing view (deduped server-side per viewer/day). Fire-and-forget. */
export async function apiRecordListingView(listingId: string | number): Promise<boolean> {
  const res = await smartAuthFetch(`/api/listings/${listingId}/view`, { method: 'POST' });
  if (!res.ok) return false;
  const data = await res.json().catch(() => null);
  return data?.counted === true;
}

export async function apiFetchMyListingStats(): Promise<MyListingStatsPayload> {
  const res = await smartAuthFetch('/api/me/listing-stats');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'دریافت آمار آگهی‌ها ناموفق بود.');
  return data;
}

export async function apiFetchUserSessions(): Promise<UserSessionItem[]> {
  const res = await smartAuthFetch('/api/me/sessions');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'دریافت نشست‌های فعال ناموفق بود.');
  return Array.isArray(data.sessions) ? (data.sessions as UserSessionItem[]) : [];
}

export async function apiRevokeUserSession(sessionId: string): Promise<void> {
  const res = await smartAuthFetch(`/api/me/sessions/${sessionId}`, { method: 'DELETE' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'لغو نشست ناموفق بود.');
}

export async function apiRevokeOtherUserSessions(): Promise<number> {
  const res = await smartAuthFetch('/api/me/sessions/revoke-others', { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'لغو نشست‌های دیگر ناموفق بود.');
  return typeof data.revoked === 'number' ? data.revoked : 0;
}

export async function apiFetchActivePromos(): Promise<DiscountCodeItem[]> {
  const res = await fetchWithTimeout('/api/promos/active');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return [];
  return Array.isArray(data.promos) ? (data.promos as DiscountCodeItem[]) : [];
}

export async function apiValidateCoupon(
  code: string,
  orderType?: PaymentOrder['orderType']
): Promise<{
  valid: boolean;
  code: string;
  title: string;
  baseAmount: number;
  discountAmount: number;
  finalAmount: number;
  orderType?: PaymentOrder['orderType'];
}> {
  const res = await smartAuthFetch('/api/billing/validate-coupon', {
    method: 'POST',
    body: JSON.stringify(orderType ? { code, orderType } : { code }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'کد تخفیف معتبر نیست.');
  return data;
}

export async function apiCreateOrder(payload: {
  orderType: PaymentOrder['orderType'];
  listingId?: string;
  trackingRef?: string;
  couponCode?: string;
}) {
  const res = await smartAuthFetch('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      listingId: payload.listingId ? Number(payload.listingId) : undefined,
      ...(payload.couponCode ? { couponCode: payload.couponCode.trim() } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ثبت سفارش ارتقا ناموفق بود.');
  return data;
}

export async function apiSubmitOrderTracking(
  orderId: string,
  payload: {
    trackingRef: string;
    payerCardLast4: string;
    payerName: string;
    receiptImageUrl?: string | null;
  }
) {
  const res = await smartAuthFetch(`/api/orders/${orderId}/tracking`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ثبت مشخصات واریز ناموفق بود.');
  return data;
}

export async function apiCreateWalletTopup(amount: number): Promise<{ order: PaymentOrder }> {
  const res = await smartAuthFetch('/api/me/wallet/topup', {
    method: 'POST',
    body: JSON.stringify({ amount }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ثبت سفارش شارژ کیف پول ناموفق بود.');
  return data;
}

export async function apiPayOrderFromWallet(
  orderId: string
): Promise<{ order: PaymentOrder; walletBalance: number }> {
  const res = await smartAuthFetch('/api/me/wallet/pay', {
    method: 'POST',
    body: JSON.stringify({ orderId: Number(orderId) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'پرداخت از کیف پول ناموفق بود.');
  return data;
}

export async function apiInitiateGatewayPayment(
  orderId: string,
  provider?: 'zarinpal' | 'zibal'
): Promise<{ redirectUrl: string; trackingId: string; provider: 'zarinpal' | 'zibal' }> {
  const res = await smartAuthFetch('/api/payments/initiate', {
    method: 'POST',
    body: JSON.stringify({ orderId: Number(orderId), ...(provider ? { provider } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'اتصال به درگاه پرداخت ناموفق بود.');
  return data;
}

// Admin Console APIs
export interface AdminOverviewPayload {
  settings: MonetizationSettings;
  readiness?: {
    smsConfigured: boolean;
    smsTemplates?: {
      credentialsConfigured: boolean;
      otpConfigured: boolean;
      listingConfigured: boolean;
      renewConfigured: boolean;
    };
    zarinpalConfigured: boolean;
    zibalConfigured: boolean;
    appUrlConfigured: boolean;
    adminEmailsConfigured: boolean;
  };
  stats: {
    totalPaidRevenue: number;
    pendingOrdersCount: number;
    activeListingsCount: number;
    pendingListingsCount: number;
    pendingReviewListingsCount?: number;
    rejectedListingsCount?: number;
    totalUsersCount: number;
    pendingKycCount: number;
    openReportsCount: number;
    blacklistCount: number;
    activeCouponsCount?: number;
    smsSentCount?: number;
    totalRentalRequestsCount?: number;
  };
  orders: PaymentOrder[];
  listings: {
    id: string;
    ownerId?: string;
    title: string;
    description?: string;
    categoryId?: string;
    brand?: string;
    model?: string;
    condition?: string;
    priceDaily?: number;
    priceWeekly?: number;
    priceMonthly?: number;
    deposit?: number;
    minDays?: number;
    maxDays?: number;
    deliveryAvailable?: boolean;
    pickupAvailable?: boolean;
    cancellationPolicy?: string;
    rules?: string[];
    specs?: { label: string; value: string }[];
    itemDeclaredValue?: number;
    lateFeeMultiplier?: number;
    images?: string[];
    ownerName: string;
    ownerPhone?: string;
    ownerEmail?: string;
    ownerCity?: string;
    ownerVerified?: boolean;
    ownerKycStatus?: string;
    city: string;
    neighborhood?: string;
    guaranteeType?: string;
    requiredDocs?: string;
    status: string;
    paymentStatus: string;
    isUrgent: boolean;
    isPelle?: boolean;
    pelleUntil?: string;
    ladderCount?: number;
    listingFeeAmount: number;
    rejectionReason?: string;
    reviewedAt?: string;
    expiresAt?: string;
    createdAt: string;
    requestsCount?: number;
    monthlyApprovedRentals?: number;
    reviewsCount?: number;
    favoritesCount?: number;
    openReportsCount?: number;
    moderation?: {
      riskLevel: 'low' | 'medium' | 'high';
      score: number;
      flags: string[];
      blockedByKeywords: boolean;
    };
  }[];
  users: {
    id: string;
    fullName: string;
    email: string;
    phone?: string;
    city?: string;
    role?: string;
    nationalCode?: string;
    bankCardLast4?: string;
    kycStatus: string;
    verified: boolean;
    isAdmin?: boolean;
    isBlacklisted: boolean;
    blacklistReason?: string;
    renterRating: number;
    renterReviewCount: number;
    monetizationPlan: string;
    planExpiresAt?: string;
    adCreditBalance: number;
    completedRentals: number;
    smsOptIn?: boolean;
    createdAt?: string;
    listingsCount?: number;
    activeListingsCount?: number;
    ordersCount?: number;
    totalSpent?: number;
    requestsAsRenter?: number;
    requestsAsOwner?: number;
  }[];
  rentalRequests?: {
    id: string;
    requestCode: string;
    listingId: string;
    listingTitle: string;
    renterId: string;
    renterName: string;
    renterPhone?: string;
    ownerId: string;
    ownerName: string;
    ownerPhone?: string;
    startDate: string;
    endDate: string;
    days: number;
    totalPrice: number;
    deposit: number;
    deliveryMethod: string;
    status: string;
    note?: string;
    approvedAt?: string;
    commissionAmount?: number;
    commissionStatus?: string;
    commissionPercent?: number;
    renterCommissionAmount?: number;
    renterCommissionPercent?: number;
    monthlyApprovedCount?: number;
    freeMonthlyApprovedLimit?: number;
    createdAt: string;
  }[];
  reports: {
    id: string;
    reportType: string;
    targetRef?: string;
    description: string;
    status: string;
    reporterName: string;
    createdAt: string;
  }[];
  blacklist: BlacklistEntry[];
}

export async function apiFetchAdminOverview(): Promise<AdminOverviewPayload> {
  const res = await smartAuthFetch('/api/admin/overview');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'دسترسی به پنل مدیریت مجاز نیست.');
  return data;
}

export async function apiUpdateAdminSettings(patch: Partial<MonetizationSettings>) {
  const res = await smartAuthFetch('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ذخیره تنظیمات تعرفه ناموفق بود.');
  return data;
}

export async function apiAdminReviewOrder(
  orderId: string,
  action: 'approve' | 'reject' | 'waive',
  adminNote?: string
) {
  const res = await smartAuthFetch(`/api/admin/orders/${orderId}/review`, {
    method: 'POST',
    body: JSON.stringify({ action, adminNote }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'بررسی سفارش ناموفق بود.');
  return data;
}

export async function apiAdminReviewKyc(
  userId: string,
  action: 'verify' | 'reject',
  note?: string
) {
  const res = await smartAuthFetch(`/api/admin/users/${userId}/kyc`, {
    method: 'POST',
    body: JSON.stringify({ action, note }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'بررسی احراز هویت ناموفق بود.');
  return data;
}

export async function apiAdminSetBlacklist(payload: {
  userId?: string;
  phone?: string;
  nationalCode?: string;
  reason: string;
  ban: boolean;
}) {
  const res = await smartAuthFetch('/api/admin/blacklist', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      userId: payload.userId ? Number(payload.userId) : undefined,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'بروزرسانی لیست سیاه ناموفق بود.');
  return data;
}

export async function apiAdminDeleteBlacklist(entryId: string) {
  const res = await smartAuthFetch(`/api/admin/blacklist/${entryId}`, { method: 'DELETE' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حذف از لیست سیاه ناموفق بود.');
  return data;
}

export async function apiAdminUpdateReportStatus(
  reportId: string,
  status: 'open' | 'reviewing' | 'resolved'
) {
  const res = await smartAuthFetch(`/api/admin/reports/${reportId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'بروزرسانی گزارش ناموفق بود.');
  return data;
}

// Public & Admin CMS APIs
export async function apiFetchCms(): Promise<SiteCmsPayload> {
  const res = await fetchWithTimeout('/api/cms');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'دریافت محتوای سایت ناموفق بود.');
  return data as SiteCmsPayload;
}

export async function apiAdminFetchCms(): Promise<SiteCmsPayload> {
  const res = await smartAuthFetch('/api/admin/cms');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'دریافت اطلاعات مدیریت محتوا ناموفق بود.');
  return data as SiteCmsPayload;
}

export async function apiAdminUpdateCmsSettings(patch: Partial<SiteCmsSettings>) {
  const res = await smartAuthFetch('/api/admin/cms/settings', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ذخیره تنظیمات محتوای سایت ناموفق بود.');
  return data as { ok: boolean; settings: SiteCmsSettings };
}

export async function apiAdminCreateRule(payload: {
  section: SiteRule['section'];
  title: string;
  body: string;
  sortOrder?: number;
  isActive?: boolean;
}) {
  const res = await smartAuthFetch('/api/admin/cms/rules', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ایجاد قانون جدید ناموفق بود.');
  return data as { ok: boolean; rule: SiteRule };
}

export async function apiAdminUpdateRule(
  ruleId: string,
  patch: Partial<{
    section: SiteRule['section'];
    title: string;
    body: string;
    sortOrder: number;
    isActive: boolean;
  }>
) {
  const res = await smartAuthFetch(`/api/admin/cms/rules/${ruleId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ویرایش قانون ناموفق بود.');
  return data as { ok: boolean; rule: SiteRule };
}

export async function apiAdminDeleteRule(ruleId: string) {
  const res = await smartAuthFetch(`/api/admin/cms/rules/${ruleId}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حذف قانون ناموفق بود.');
  return data as { ok: boolean };
}

export interface GuideWritePayload {
  slug: string;
  title: string;
  categoryLabel: string;
  readTime: string;
  summary: string;
  searchCategoryId?: string | null;
  sections: SiteGuide['sections'];
  published?: boolean;
}

export async function apiAdminCreateGuide(payload: GuideWritePayload) {
  const res = await smartAuthFetch('/api/admin/cms/guides', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ثبت مقاله جدید ناموفق بود.');
  return data as { ok: boolean; guide: SiteGuide };
}

export async function apiAdminUpdateGuide(guideId: string, patch: Partial<GuideWritePayload>) {
  const res = await smartAuthFetch(`/api/admin/cms/guides/${guideId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ویرایش مقاله ناموفق بود.');
  return data as { ok: boolean; guide: SiteGuide };
}

export async function apiAdminDeleteGuide(guideId: string) {
  const res = await smartAuthFetch(`/api/admin/cms/guides/${guideId}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حذف مقاله ناموفق بود.');
  return data as { ok: boolean };
}

// Admin Moderation & Full Edit Helpers
export async function apiAdminUpdateListing(
  listingId: string,
  patch: {
    title?: string;
    description?: string;
    city?: string;
    neighborhood?: string;
    categoryId?: string;
    priceDaily?: number;
    priceWeekly?: number | null;
    priceMonthly?: number | null;
    deposit?: number;
    guaranteeType?: string;
    requiredDocs?: string;
    cancellationPolicy?: string;
    status?: 'active' | 'paused' | 'expired' | 'pending_payment' | 'pending_review' | 'rejected';
    isUrgent?: boolean;
    isPelle?: boolean;
    paymentStatus?: 'paid' | 'pending_payment' | 'waived';
    rejectionReason?: string | null;
    extendDays?: number;
  }
) {
  const res = await smartAuthFetch(`/api/admin/listings/${listingId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'بروزرسانی آگهی ناموفق بود.');
  return data as { ok: boolean };
}

export async function apiAdminReviewListing(
  listingId: string,
  action: 'approve' | 'reject',
  reason?: string,
  sendEmergencySms = false
) {
  const res = await smartAuthFetch(`/api/admin/listings/${listingId}/review`, {
    method: 'POST',
    body: JSON.stringify({
      action,
      ...(reason ? { reason } : {}),
      ...(sendEmergencySms ? { sendEmergencySms: true } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'بررسی آگهی ناموفق بود.');
  return data as { ok: boolean; status: string };
}

export async function apiAdminDeleteListing(listingId: string) {
  const res = await smartAuthFetch(`/api/admin/listings/${listingId}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حذف آگهی ناموفق بود.');
  return data as { ok: boolean };
}

export async function apiAdminBulkReviewListings(
  listingIds: string[],
  action: 'approve' | 'pause'
) {
  const res = await smartAuthFetch('/api/admin/listings/bulk-review', {
    method: 'POST',
    body: JSON.stringify({ listingIds: listingIds.map(Number), action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'عملیات گروهی روی آگهی‌ها ناموفق بود.');
  return data as { ok: boolean; count: number };
}

export async function apiAdminUpdateUserControls(
  userId: string,
  patch: {
    isAdmin?: boolean;
    adCreditDelta?: number;
    adCreditBalance?: number;
    fullName?: string;
    city?: string;
    email?: string;
    phone?: string | null;
    monetizationPlan?: 'free' | 'pro' | 'agency';
    smsOptIn?: boolean;
  }
) {
  const res = await smartAuthFetch(`/api/admin/users/${userId}/controls`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'تغییر وضعیت کاربر ناموفق بود.');
  return data as { ok: boolean };
}

export async function apiAdminNotifyUser(
  userId: string,
  payload: { title: string; description: string }
) {
  const res = await smartAuthFetch(`/api/admin/users/${userId}/notify`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ارسال اعلان ناموفق بود.');
  return data as { ok: boolean };
}

export async function apiAdminDeleteOrder(orderId: string) {
  const res = await smartAuthFetch(`/api/admin/orders/${orderId}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حذف سفارش ناموفق بود.');
  return data as { ok: boolean };
}

export async function apiAdminFetchPromosAndSms(): Promise<{
  discounts: DiscountCodeItem[];
  smsLogs: SmsLogItem[];
  smsTemplates: {
    credentialsConfigured: boolean;
    otpConfigured: boolean;
    listingConfigured: boolean;
    renewConfigured: boolean;
  };
}> {
  const res = await smartAuthFetch('/api/admin/promos-and-sms');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'دریافت اطلاعات پیامک و تخفیف‌ها ناموفق بود.');
  return data;
}

export async function apiAdminCreateDiscount(payload: {
  code: string;
  title: string;
  description?: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount?: number;
  appliesTo: string;
  usageLimit?: number | null;
  perUserLimit?: number;
  expiresInDays?: number | null;
  isPublicPromo?: boolean;
}) {
  const res = await smartAuthFetch('/api/admin/discounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ایجاد کد تخفیف ناموفق بود.');
  return data;
}

export async function apiAdminToggleDiscount(id: string, isActive: boolean) {
  const res = await smartAuthFetch(`/api/admin/discounts/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'تغییر وضعیت کد تخفیف ناموفق بود.');
  return data;
}

export async function apiAdminDeleteDiscount(id: string) {
  const res = await smartAuthFetch(`/api/admin/discounts/${id}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حذف کد تخفیف ناموفق بود.');
  return data;
}

export async function apiAdminSendRenewalReminders(): Promise<{
  ok: boolean;
  checked: number;
  reminded: number;
}> {
  const res = await smartAuthFetch('/api/admin/sms/send-renewal-reminders', {
    method: 'POST',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ارسال یادآوری تمدید ناموفق بود.');
  return data;
}

export async function apiAdminSendEmergencySms(payload: {
  phone: string;
  message: string;
}): Promise<{
  ok: boolean;
  status: 'sent' | 'queued_not_configured' | 'failed';
  detail: string;
  userFound: boolean;
}> {
  const res = await smartAuthFetch('/api/admin/sms/emergency', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'ارسال پیامک اضطراری ناموفق بود.');
  return data;
}
