import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID, phone:<number>, or seeded owner slug
    email: text('email').notNull(),
    phone: text('phone'),
    fullName: text('full_name').notNull(),
    avatarInitials: text('avatar_initials').notNull().default('کا'),
    avatarBg: text('avatar_bg').notNull().default('bg-teal-700'),
    city: text('city').notNull().default('تهران'),
    // City last chosen in the home/search filter; restored on the next login (null = never chosen).
    lastSearchCity: text('last_search_city'),
    role: text('role').notNull().default('renter'), // 'renter' | 'owner'
    verified: boolean('verified').notNull().default(false),
    verificationNote: text('verification_note'),
    responseTime: text('response_time').notNull().default('کمتر از ۱ ساعت'),
    memberSince: text('member_since').notNull().default('دی ۱۴۰۵'),
    completedRentals: integer('completed_rentals').notNull().default(0),
    // 5-Layer Trust & Safety fields
    nationalCode: text('national_code'),
    bankCardLast4: text('bank_card_last4'),
    kycStatus: text('kyc_status').notNull().default('unverified'), // 'unverified' | 'pending' | 'verified' | 'rejected'
    isBlacklisted: boolean('is_blacklisted').notNull().default(false),
    blacklistReason: text('blacklist_reason'),
    deletedAt: timestamp('deleted_at'), // set when the account owner deletes their account (soft delete)
    renterRating: real('renter_rating').notNull().default(5),
    renterReviewCount: integer('renter_review_count').notNull().default(0),
    // Site-owner admin & monetization package fields
    isAdmin: boolean('is_admin').notNull().default(false),
    monetizationPlan: text('monetization_plan').notNull().default('free'), // 'free' | 'pro' | 'agency'
    planExpiresAt: timestamp('plan_expires_at'),
    adCreditBalance: integer('ad_credit_balance').notNull().default(0),
    walletBalance: bigint('wallet_balance', { mode: 'number' }).notNull().default(0), // prepaid Toman balance for listing/renewal fees
    smsOptIn: boolean('sms_opt_in').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_phone_idx').on(table.phone)]
);

export const categories = pgTable('categories', {
  id: text('id').primaryKey(), // slug e.g. 'cameras'
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  iconName: text('icon_name').notNull().default('Package'),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const listings = pgTable('listings', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  ownerId: integer('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  categoryId: text('category_id')
    .references(() => categories.id)
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  city: text('city').notNull(),
  neighborhood: text('neighborhood').notNull(),
  latitude: real('latitude'),
  longitude: real('longitude'),
  brand: text('brand'),
  model: text('model'),
  condition: text('condition').notNull().default('در حد نو'),
  priceDaily: bigint('price_daily', { mode: 'number' }).notNull(),
  priceWeekly: bigint('price_weekly', { mode: 'number' }),
  priceMonthly: bigint('price_monthly', { mode: 'number' }),
  deposit: bigint('deposit', { mode: 'number' }).notNull().default(0),
  minDays: integer('min_days').notNull().default(1),
  maxDays: integer('max_days').notNull().default(30),
  deliveryAvailable: boolean('delivery_available').notNull().default(false),
  pickupAvailable: boolean('pickup_available').notNull().default(true),
  images: jsonb('images').$type<string[]>().notNull().default([]),
  hasVideo: boolean('has_video').notNull().default(false),
  artType: text('art_type').notNull().default('camera'),
  rules: jsonb('rules').$type<string[]>().notNull().default([]),
  requiredDocs: text('required_docs').notNull().default('کارت ملی هوشمند'),
  cancellationPolicy: text('cancellation_policy')
    .notNull()
    .default('لغو رایگان تا ۲۴ ساعت قبل از تحویل'),
  rating: real('rating').notNull().default(5),
  reviewCount: integer('review_count').notNull().default(0),
  featured: boolean('featured').notNull().default(false),
  recommended: boolean('recommended').notNull().default(false),
  isNew: boolean('is_new').notNull().default(true),
  status: text('status').notNull().default('active'), // 'active' | 'draft' | 'paused' | 'pending_payment' | 'pending_review' | 'rejected' | 'expired'
  unavailableDays: jsonb('unavailable_days').$type<number[]>().notNull().default([]),
  // 5-Layer Safety terms
  guaranteeType: text('guarantee_type').notNull().default('ودیعه نقدی'),
  lateFeeMultiplier: real('late_fee_multiplier').notNull().default(1.5),
  itemDeclaredValue: bigint('item_declared_value', { mode: 'number' }).notNull().default(0),
  // Divar-style monetization & promotion fields
  isUrgent: boolean('is_urgent').notNull().default(false),
  urgentUntil: timestamp('urgent_until'),
  ladderedAt: timestamp('laddered_at'),
  ladderCount: integer('ladder_count').notNull().default(0),
  ownerEditCount: integer('owner_edit_count').notNull().default(0), // owner content edits used (max 3, see updateListingForOwner)
  pelleUntil: timestamp('pelle_until'),
  expiryReminderSentAt: timestamp('expiry_reminder_sent_at'),
  expiresAt: timestamp('expires_at'),
  listingFeeAmount: bigint('listing_fee_amount', { mode: 'number' }).notNull().default(0),
  paymentStatus: text('payment_status').notNull().default('paid'), // 'paid' | 'pending_payment' | 'waived'
  // Admin content moderation fields
  rejectionReason: text('rejection_reason'),
  reviewedAt: timestamp('reviewed_at'),
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('listings_status_expires_idx').on(table.status, table.expiresAt),
  index('listings_owner_idx').on(table.ownerId),
  index('listings_status_category_idx').on(table.status, table.categoryId),
  index('listings_status_created_idx').on(table.status, table.createdAt),
  index('listings_status_ladder_idx').on(table.status, table.ladderedAt),
  index('listings_status_price_idx').on(table.status, table.priceDaily),
  index('listings_status_city_idx').on(table.status, table.city),
]);

export const listingSpecs = pgTable('listing_specs', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id')
    .references(() => listings.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(),
  value: text('value').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
}, (table) => [index('listing_specs_listing_idx').on(table.listingId)]);

export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    listingId: integer('listing_id')
      .references(() => listings.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('favorites_user_listing_idx').on(table.userId, table.listingId),
    index('favorites_listing_idx').on(table.listingId),
  ]
);

/**
 * One row per (listing, viewer, UTC day) — the unique index is the dedup
 * mechanism for view counting: repeat views by the same viewer on the
 * same day do not inflate the owner's statistics. viewerKey is either
 * `u:<userId>` for signed-in viewers or `a:<sha256(ip|ua)[:32]>` for
 * guests (raw IPs are never stored). Owner views are never recorded.
 */
export const listingViews = pgTable(
  'listing_views',
  {
    id: serial('id').primaryKey(),
    listingId: integer('listing_id')
      .references(() => listings.id, { onDelete: 'cascade' })
      .notNull(),
    viewerKey: text('viewer_key').notNull(),
    viewDate: text('view_date').notNull(), // YYYY-MM-DD (UTC)
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('listing_views_dedup_idx').on(table.listingId, table.viewerKey, table.viewDate),
    index('listing_views_listing_date_idx').on(table.listingId, table.viewDate),
  ]
);

export const rentalRequests = pgTable('rental_requests', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id')
    .references(() => listings.id, { onDelete: 'cascade' })
    .notNull(),
  renterId: integer('renter_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  ownerId: integer('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  startDateLabel: text('start_date_label').notNull(),
  endDateLabel: text('end_date_label').notNull(),
  days: integer('days').notNull(),
  rentalFee: bigint('rental_fee', { mode: 'number' }).notNull(),
  serviceFee: bigint('service_fee', { mode: 'number' }).notNull().default(0),
  deposit: bigint('deposit', { mode: 'number' }).notNull().default(0),
  totalEstimated: bigint('total_estimated', { mode: 'number' }).notNull(),
  status: text('status').notNull().default('در انتظار تایید'),
  notes: text('notes'),
  // Digital Contract & Handover / Return Evidence (Layers 2, 3, 4)
  contractCode: text('contract_code'),
  guaranteeNote: text('guarantee_note'),
  lateFeePerDay: bigint('late_fee_per_day', { mode: 'number' }).notNull().default(0),
  handoverPhotos: jsonb('handover_photos').$type<string[]>().notNull().default([]),
  handoverNote: text('handover_note'),
  handoverConfirmedByOwner: boolean('handover_confirmed_by_owner').notNull().default(false),
  handoverConfirmedByRenter: boolean('handover_confirmed_by_renter').notNull().default(false),
  handoverConfirmedAt: timestamp('handover_confirmed_at'),
  returnPhotos: jsonb('return_photos').$type<string[]>().notNull().default([]),
  returnNote: text('return_note'),
  returnConfirmedByOwner: boolean('return_confirmed_by_owner').notNull().default(false),
  returnConfirmedByRenter: boolean('return_confirmed_by_renter').notNull().default(false),
  returnConfirmedAt: timestamp('return_confirmed_at'),
  extensionRequestedDays: integer('extension_requested_days'),
  extensionStatus: text('extension_status').notNull().default('none'), // 'none' | 'pending' | 'approved' | 'rejected'
  reminderSent: boolean('reminder_sent').notNull().default(false),
  // Approval tracking & monthly site commission (6th+ approved rental per listing per Jalali month)
  approvedAt: timestamp('approved_at'),
  commissionAmount: bigint('commission_amount', { mode: 'number' }).notNull().default(0),
  commissionStatus: text('commission_status').notNull().default('none'), // 'none' | 'pending_payment' | 'paid' | 'waived'
  commissionOrderId: integer('commission_order_id'),
  // Snapshot of the owner percent actually applied (plan-aware) + the
  // optional renter-side share, kept for a transparent invoice breakdown.
  commissionPercent: real('commission_percent').notNull().default(0),
  renterCommissionAmount: bigint('renter_commission_amount', { mode: 'number' }).notNull().default(0),
  renterCommissionPercent: real('renter_commission_percent').notNull().default(0),
  // Plain integer (like commissionOrderId above) to avoid a circular
  // type reference: paymentOrders already references rentalRequests.
  renterCommissionOrderId: integer('renter_commission_order_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('rental_requests_listing_idx').on(table.listingId),
  index('rental_requests_renter_idx').on(table.renterId),
  index('rental_requests_owner_idx').on(table.ownerId),
  index('rental_requests_status_created_idx').on(table.status, table.createdAt),
  index('rental_requests_owner_status_approved_idx').on(
    table.ownerId,
    table.status,
    table.approvedAt
  ),
]);

// Persisted monthly approved rental counter per listing (Jalali period key e.g. '1405-10')
export const listingMonthlyRentalStats = pgTable(
  'listing_monthly_rental_stats',
  {
    id: serial('id').primaryKey(),
    listingId: integer('listing_id')
      .references(() => listings.id, { onDelete: 'cascade' })
      .notNull(),
    periodKey: text('period_key').notNull(),
    approvedCount: integer('approved_count').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('listing_monthly_rental_stats_listing_period_idx').on(table.listingId, table.periodKey),
    index('listing_monthly_rental_stats_period_idx').on(table.periodKey),
  ]
);

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id')
    .references(() => listings.id, { onDelete: 'cascade' })
    .notNull(),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  authorInitials: text('author_initials').notNull().default('کا'),
  rating: real('rating').notNull(),
  comment: text('comment').notNull(),
  verifiedRental: boolean('verified_rental').notNull().default(false),
  dateLabel: text('date_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('reviews_listing_idx').on(table.listingId),
  index('reviews_author_idx').on(table.authorId),
]);

export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    listingId: integer('listing_id')
      .references(() => listings.id, { onDelete: 'cascade' })
      .notNull(),
    renterId: integer('renter_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ownerId: integer('owner_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lastMessageAt: timestamp('last_message_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('conversations_unique_idx').on(table.listingId, table.renterId, table.ownerId),
    index('conversations_renter_idx').on(table.renterId),
    index('conversations_owner_idx').on(table.ownerId),
  ]
);

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  senderId: integer('sender_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  text: text('text'),
  imageUrl: text('image_url'),
  isRentalShortcut: boolean('is_rental_shortcut').notNull().default(false),
  // Set when the OTHER participant opens the conversation (real unread
  // counts). NULL = not yet seen by the recipient.
  readAt: timestamp('read_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('messages_conversation_created_idx').on(table.conversationId, table.createdAt),
  index('messages_conversation_read_idx').on(table.conversationId, table.readAt),
]);

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  type: text('type').notNull().default('system'), // 'request' | 'message' | 'system' | 'safety' | 'payment'
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('notifications_user_read_idx').on(table.userId, table.read),
  index('notifications_user_created_idx').on(table.userId, table.createdAt),
]);

export const safetyReports = pgTable('safety_reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id').references(() => users.id, { onDelete: 'set null' }),
  reportType: text('report_type').notNull(), // 'listing' | 'user' | 'dispute'
  targetRef: text('target_ref'),
  description: text('description').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'reviewing' | 'resolved'
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('safety_reports_status_created_idx').on(table.status, table.createdAt),
]);

export const otpCodes = pgTable('otp_codes', {
  id: serial('id').primaryKey(),
  phone: text('phone').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  consumed: boolean('consumed').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('otp_codes_phone_consumed_idx').on(table.phone, table.consumed, table.expiresAt),
]);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull(),
    userAgent: text('user_agent'),
    ipAddress: text('ip_address'),
    expiresAt: timestamp('expires_at').notNull(),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_sessions_token_hash_idx').on(table.tokenHash),
    index('user_sessions_user_expires_idx').on(table.userId, table.expiresAt),
  ]
);

// Layer 5: Two-way renter ratings (owners rate renters on punctuality & care)
export const renterReviews = pgTable(
  'renter_reviews',
  {
    id: serial('id').primaryKey(),
    requestId: integer('request_id')
      .references(() => rentalRequests.id, { onDelete: 'cascade' })
      .notNull(),
    renterId: integer('renter_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ownerId: integer('owner_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    rating: real('rating').notNull(),
    onTimeReturn: boolean('on_time_return').notNull().default(true),
    itemConditionOk: boolean('item_condition_ok').notNull().default(true),
    comment: text('comment').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('renter_reviews_request_idx').on(table.requestId),
    index('renter_reviews_renter_idx').on(table.renterId),
    index('renter_reviews_owner_idx').on(table.ownerId),
  ]
);

// Layer 5: Blacklist for verified fraud/non-return offenders
export const blacklistEntries = pgTable('blacklist_entries', {
  id: serial('id').primaryKey(),
  phone: text('phone'),
  nationalCode: text('national_code'),
  reason: text('reason').notNull(),
  addedByUserId: integer('added_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('blacklist_phone_idx').on(table.phone),
  index('blacklist_national_code_idx').on(table.nationalCode),
]);

// Site-Owner Monetization Settings (single row id = 1, editable from admin console)
export const monetizationSettings = pgTable('monetization_settings', {
  id: integer('id').primaryKey(),
  itemListingFee: bigint('item_listing_fee', { mode: 'number' }).notNull().default(30000),
  shortStayListingFee: bigint('short_stay_listing_fee', { mode: 'number' }).notNull().default(30000),
  longTermListingFee: bigint('long_term_listing_fee', { mode: 'number' }).notNull().default(50000),
  ladderFee: bigint('ladder_fee', { mode: 'number' }).notNull().default(25000),
  pelleFee: bigint('pelle_fee', { mode: 'number' }).notNull().default(65000),
  pelleDays: integer('pelle_days').notNull().default(5),
  urgentFee: bigint('urgent_fee', { mode: 'number' }).notNull().default(45000),
  renewFee: bigint('renew_fee', { mode: 'number' }).notNull().default(30000),
  proPackagePrice: bigint('pro_package_price', { mode: 'number' }).notNull().default(290000),
  agencyPackagePrice: bigint('agency_package_price', { mode: 'number' }).notNull().default(690000),
  // Number of listing credits granted by each package purchase.
  proPackageListings: integer('pro_package_listings').notNull().default(10),
  agencyPackageListings: integer('agency_package_listings').notNull().default(35),
  listingValidityDays: integer('listing_validity_days').notNull().default(30),
  reminderDaysBeforeExpiry: integer('reminder_days_before_expiry').notNull().default(4),
  smsNotificationsEnabled: boolean('sms_notifications_enabled').notNull().default(false),
  welcomeCreditAmount: integer('welcome_credit_amount').notNull().default(0),
  firstListingFree: boolean('first_listing_free').notNull().default(false),
  freeListingDays: integer('free_listing_days').notNull().default(30),
  freeListingMaxCount: integer('free_listing_max_count').notNull().default(1), // free listings per user (default: only the first); 0 = unlimited within freeListingDays (legacy)
  freePelleDays: integer('free_pelle_days').notNull().default(365),
  freePellePerListingCount: integer('free_pelle_per_listing_count').notNull().default(1),
  freeLadderDays: integer('free_ladder_days').notNull().default(365),
  freeLadderCount: integer('free_ladder_count').notNull().default(0),
  freeUrgentDays: integer('free_urgent_days').notNull().default(365),
  freeUrgentCount: integer('free_urgent_count').notNull().default(0),
  freeRenewDays: integer('free_renew_days').notNull().default(365),
  freeRenewCount: integer('free_renew_count').notNull().default(1), // free renewals per user (default: once, on one listing); 0 = paid
  freeApprovedRentalsPerMonth: integer('free_approved_rentals_per_month').notNull().default(5),
  rentalCommissionPercent: real('rental_commission_percent').notNull().default(5),
  // Optional renter-side share of each approved rental (default 0 = free for renters).
  renterCommissionPercent: real('renter_commission_percent').notNull().default(0),
  // Discounted owner percents for package holders; null = standard percent applies.
  proCommissionPercent: real('pro_commission_percent'),
  agencyCommissionPercent: real('agency_commission_percent'),
  requirePaymentBeforePublish: boolean('require_payment_before_publish').notNull().default(true),
  requireAdminApproval: boolean('require_admin_approval').notNull().default(true),
  autoApproveVerifiedUsers: boolean('auto_approve_verified_users').notNull().default(false),
  autoPauseReportThreshold: integer('auto_pause_report_threshold').notNull().default(3),
  bannedKeywords: text('banned_keywords').notNull().default(''),
  gatewayMode: text('gateway_mode').notNull().default('manual'), // 'manual' | 'zarinpal' | 'zibal'
  manualCardNumber: text('manual_card_number').notNull().default(''),
  manualAccountOwner: text('manual_account_owner').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Revenue Ledger & Payment Orders (works offline/manual now & gateway-ready later)
export const paymentOrders = pgTable('payment_orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  listingId: integer('listing_id').references(() => listings.id, { onDelete: 'set null' }),
  rentalRequestId: integer('rental_request_id').references(() => rentalRequests.id, { onDelete: 'set null' }),
  orderType: text('order_type').notNull(), // 'listing_fee' | 'ladder' | 'pelle' | 'urgent' | 'renew' | 'package_pro' | 'package_agency' | 'rental_commission'
  amount: bigint('amount', { mode: 'number' }).notNull(),
  discountAmount: bigint('discount_amount', { mode: 'number' }).notNull().default(0),
  couponCode: text('coupon_code'),
  status: text('status').notNull().default('pending'), // 'pending' | 'awaiting_review' | 'paid' | 'rejected' | 'waived'
  paymentMethod: text('payment_method').notNull().default('manual_card'), // 'manual_card' | 'free_quota' | 'gateway_pending' | 'admin_waived'
  trackingRef: text('tracking_ref'),
  // Gateway authority/ref are kept separately from trackingRef so a
  // card-to-card tracking code submitted earlier is never overwritten
  // (and can never be silently reused on another order).
  gatewayAuthority: text('gateway_authority'),
  gatewayRefId: text('gateway_ref_id'),
  payerCardLast4: text('payer_card_last4'),
  payerName: text('payer_name'),
  receiptImageUrl: text('receipt_image_url'),
  // SHA-256 of the receipt image data URL: blocks reusing the same
  // receipt screenshot across orders (even with a different code).
  receiptImageHash: text('receipt_image_hash'),
  trackingAttempts: integer('tracking_attempts').notNull().default(0),
  adminNote: text('admin_note'),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('payment_orders_user_created_idx').on(table.userId, table.createdAt),
  index('payment_orders_status_created_idx').on(table.status, table.createdAt),
  index('payment_orders_listing_idx').on(table.listingId),
  index('payment_orders_rental_request_idx').on(table.rentalRequestId),
  index('payment_orders_gateway_authority_idx').on(table.gatewayAuthority),
  index('payment_orders_receipt_hash_idx').on(table.receiptImageHash),
]);

// SMS notification audit log (tracks Melipayamak deliveries & queued reminders)
export const smsLogs = pgTable('sms_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  listingId: integer('listing_id').references(() => listings.id, { onDelete: 'set null' }),
  phone: text('phone').notNull(),
  eventType: text('event_type').notNull(), // 'listing_created' | 'listing_approved' | 'listing_rejected' | 'renew_reminder' | 'listing_expired' | 'promotion_applied' | 'manual_admin'
  message: text('message').notNull(),
  status: text('status').notNull().default('queued_not_configured'), // 'pending' | 'processing' | 'sent' | 'failed' | 'queued_not_configured'
  providerDetail: text('provider_detail'),
  // SMS retry queue (phase 2): rows are persisted as 'pending' before sending
  // and retried by processPendingSmsQueue with backoff; 'patternText'/'bodyEnv'
  // hold the exact provider payload needed for a retry.
  patternText: text('pattern_text'),
  bodyEnv: text('body_env'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('sms_logs_created_idx').on(table.createdAt),
  index('sms_logs_user_created_idx').on(table.userId, table.createdAt),
]);

// Shared (multi-process) rate-limit counters. One row per limiter+IP key;
// the fixed window is [reset_at - window, reset_at). Expired rows are swept
// periodically by the server (see src/server/rateLimit.ts). Replaces the
// previous per-process in-memory limiter, which reset on every restart and
// was not shared between instances.
export const rateLimitHits = pgTable(
  'rate_limit_hits',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull().default(0),
    resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('rate_limit_hits_reset_at_idx').on(table.resetAt)]
);

// Promotional discount codes / campaigns managed from admin panel
export const discountCodes = pgTable('discount_codes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  discountType: text('discount_type').notNull().default('percent'), // 'percent' | 'fixed'
  discountValue: bigint('discount_value', { mode: 'number' }).notNull(),
  maxDiscountAmount: bigint('max_discount_amount', { mode: 'number' }),
  minOrderAmount: bigint('min_order_amount', { mode: 'number' }).notNull().default(0),
  appliesTo: text('applies_to').notNull().default('all'), // 'all' | 'listing_fee' | 'ladder' | 'pelle' | 'urgent' | 'renew' | 'package_pro' | 'package_agency'
  usageLimit: integer('usage_limit'),
  usedCount: integer('used_count').notNull().default(0),
  perUserLimit: integer('per_user_limit').notNull().default(1),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').notNull().default(true),
  isPublicPromo: boolean('is_public_promo').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Per-user coupon redemption tracking (enforces perUserLimit safely)
export const discountRedemptions = pgTable('discount_redemptions', {
  id: serial('id').primaryKey(),
  discountCodeId: integer('discount_code_id')
    .references(() => discountCodes.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  orderId: integer('order_id').references(() => paymentOrders.id, { onDelete: 'set null' }),
  discountAmount: bigint('discount_amount', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('discount_redemptions_code_user_idx').on(table.discountCodeId, table.userId),
]);

// Admin-managed site settings, announcement banner, hero copy, and contact info (single row id = 1)
export const siteSettings = pgTable('site_settings', {
  id: integer('id').primaryKey(),
  heroTitle: text('hero_title').notNull().default('هر چیزی که نیاز داری، لازم نیست بخری؛ اجاره کن!'),
  heroSubtitle: text('hero_subtitle')
    .notNull()
    .default(
      'دوربین حرفه‌ای، ابزار تخصصی، خودرو یا اقامتگاه را مستقیماً از مالکان واقعی با شفافیت کامل در اجاره‌بها و ودیعه قابل بازگشت اجاره کنید.'
    ),
  announcementText: text('announcement_text').notNull().default(''),
  announcementEnabled: boolean('announcement_enabled').notNull().default(false),
  supportEmail: text('support_email').notNull().default('mehdi.kharazi.asl67@gmail.com'),
  supportPhone: text('support_phone').notNull().default(''),
  supportHours: text('support_hours').notNull().default('شنبه تا پنج‌شنبه، ساعت ۹ تا ۲۰'),
  footerAbout: text('footer_about')
    .notNull()
    .default(
      'پلتفرم آنلاین اجاره کالا، تجهیزات تخصصی و املاک در ایران. بدون کارمزد از اجاره‌گیرنده، با شفافیت کامل در نمایش قیمت و ودیعه و ۵ لایه امنیت تحویل.'
    ),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Admin-managed editable/deletable rules for Terms, Privacy, and Trust/Safety pages
export const siteRules = pgTable('site_rules', {
  id: serial('id').primaryKey(),
  section: text('section').notNull().default('terms'), // 'terms' | 'privacy' | 'safety'
  title: text('title').notNull(),
  body: text('body').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Admin-managed editable/creatable/deletable rental guides and blog articles
export const siteGuides = pgTable('site_guides', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  categoryLabel: text('category_label').notNull().default('راهنمای اجاره'),
  readTime: text('read_time').notNull().default('۳ دقیقه مطالعه'),
  summary: text('summary').notNull(),
  searchCategoryId: text('search_category_id'),
  sections: jsonb('sections')
    .$type<{ heading: string; paragraphs: string[]; bullets?: string[] }[]>()
    .notNull()
    .default([]),
  published: boolean('published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  listings: many(listings),
  favorites: many(favorites),
  notifications: many(notifications),
}));

export const listingsRelations = relations(listings, ({ one, many }) => ({
  owner: one(users, {
    fields: [listings.ownerId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [listings.categoryId],
    references: [categories.id],
  }),
  specs: many(listingSpecs),
  reviews: many(reviews),
  rentalRequests: many(rentalRequests),
}));

export const listingSpecsRelations = relations(listingSpecs, ({ one }) => ({
  listing: one(listings, {
    fields: [listingSpecs.listingId],
    references: [listings.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  listing: one(listings, {
    fields: [reviews.listingId],
    references: [listings.id],
  }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  listing: one(listings, {
    fields: [conversations.listingId],
    references: [listings.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));
