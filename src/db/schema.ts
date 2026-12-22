import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID or seeded owner slug
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  avatarInitials: text('avatar_initials').notNull().default('کا'),
  avatarBg: text('avatar_bg').notNull().default('bg-teal-700'),
  city: text('city').notNull().default('تهران'),
  role: text('role').notNull().default('renter'), // 'renter' | 'owner'
  verified: boolean('verified').notNull().default(false),
  verificationNote: text('verification_note'),
  responseTime: text('response_time').notNull().default('کمتر از ۱ ساعت'),
  memberSince: text('member_since').notNull().default('دی ۱۴۰۵'),
  completedRentals: integer('completed_rentals').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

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
  status: text('status').notNull().default('active'), // 'active' | 'draft' | 'paused'
  unavailableDays: jsonb('unavailable_days').$type<number[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const listingSpecs = pgTable('listing_specs', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id')
    .references(() => listings.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(),
  value: text('value').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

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
  (table) => [uniqueIndex('favorites_user_listing_idx').on(table.userId, table.listingId)]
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
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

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
});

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
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  type: text('type').notNull().default('system'), // 'request' | 'message' | 'system' | 'safety'
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const safetyReports = pgTable('safety_reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id').references(() => users.id, { onDelete: 'set null' }),
  reportType: text('report_type').notNull(), // 'listing' | 'user' | 'dispute'
  targetRef: text('target_ref'),
  description: text('description').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'reviewing' | 'resolved'
  createdAt: timestamp('created_at').defaultNow().notNull(),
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
