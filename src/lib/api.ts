import { authFetch } from './firebase.ts';
import type {
  Category,
  Listing,
  MessageThread,
  NotificationItem,
  OwnerProfile,
  RentalRequest,
} from '../types/marketplace.ts';

export interface MarketplacePayload {
  categories: Category[];
  owners: Record<string, OwnerProfile>;
  listings: Listing[];
}

export interface UserBootstrapPayload {
  user: {
    id: string;
    uid: string;
    email: string;
    fullName: string;
    avatarInitials: string;
    city: string;
    role: 'renter' | 'owner';
    verified: boolean;
  };
  favorites: string[];
  requests: RentalRequest[];
  notifications: NotificationItem[];
  conversations: MessageThread[];
}

export async function fetchMarketplace(): Promise<MarketplacePayload> {
  const res = await fetch('/api/marketplace');
  if (!res.ok) {
    throw new Error('دریافت لیست کالاها از سرور ناموفق بود.');
  }
  return res.json();
}

export async function fetchCurrentUserData(): Promise<UserBootstrapPayload> {
  const res = await authFetch('/api/me');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'خطا در دریافت اطلاعات حساب کاربری');
  }
  return res.json();
}

export async function apiToggleFavorite(listingId: string): Promise<{ favorited: boolean }> {
  const res = await authFetch('/api/favorites/toggle', {
    method: 'POST',
    body: JSON.stringify({ listingId: Number(listingId) }),
  });
  if (!res.ok) throw new Error('تغییر وضعیت نشان‌شده ناموفق بود.');
  return res.json();
}

export async function apiCreateListing(payload: Record<string, unknown>) {
  const res = await authFetch('/api/listings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'ثبت آگهی در پایگاه داده ناموفق بود.');
  }
  return res.json();
}

export async function apiCreateRentalRequest(payload: {
  listingId: string;
  startDateLabel: string;
  endDateLabel: string;
  days: number;
  notes?: string;
}) {
  const res = await authFetch('/api/requests', {
    method: 'POST',
    body: JSON.stringify({ ...payload, listingId: Number(payload.listingId) }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'ثبت درخواست اجاره ناموفق بود.');
  }
  return res.json();
}

export async function apiUpdateRequestStatus(requestId: string, status: RentalRequest['status']) {
  const res = await authFetch(`/api/requests/${requestId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'تغییر وضعیت درخواست ناموفق بود.');
  }
  return res.json();
}

export async function apiOpenConversation(listingId: string) {
  const res = await authFetch('/api/conversations', {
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
  const res = await authFetch(`/api/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('ارسال پیام ناموفق بود.');
  return res.json();
}

export async function apiSubmitSafetyReport(payload: {
  reportType: 'listing' | 'user' | 'dispute';
  targetRef?: string;
  description: string;
}) {
  const res = await fetch('/api/safety-reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('ثبت گزارش ناموفق بود.');
  return res.json();
}

export async function apiMarkNotificationsRead() {
  const res = await authFetch('/api/notifications/read-all', { method: 'POST' });
  if (!res.ok) throw new Error('بروزرسانی اعلان‌ها ناموفق بود.');
}
