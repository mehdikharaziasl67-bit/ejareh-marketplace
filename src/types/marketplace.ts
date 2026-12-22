export type DesignConcept = 'classic' | 'dark' | 'hybrid';

export type AppView =
  | 'home'
  | 'search'
  | 'detail'
  | 'wizard'
  | 'dashboard'
  | 'messages'
  | 'safety'
  | 'concepts';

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
  cancellationPolicy: string;
  requiredDocs: string;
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
}

export interface MessageItem {
  id: string;
  sender: 'me' | 'other';
  text?: string;
  imageUrl?: string;
  timestamp: string;
  isRentalShortcut?: boolean;
  rentalSummary?: string;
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
  read: boolean;
  type: 'request' | 'message' | 'system' | 'safety';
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
  deposit: string;
  minDays: string;
  maxDays: string;
  discountPercent: string;
  city: string;
  neighborhood: string;
  address: string;
  mapPoint: { x: number; y: number };
  deliveryAvailable: boolean;
  pickupAvailable: boolean;
  requiredDocs: string;
  securityNotes: string;
  cancellationPolicy: string;
  specialConditions: string;
}
