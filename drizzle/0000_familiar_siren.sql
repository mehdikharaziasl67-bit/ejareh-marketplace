CREATE TABLE "blacklist_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"phone" text,
	"national_code" text,
	"reason" text NOT NULL,
	"added_by_user_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"icon_name" text DEFAULT 'Package' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"renter_id" integer NOT NULL,
	"owner_id" integer NOT NULL,
	"last_message_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discount_codes" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"discount_type" text DEFAULT 'percent' NOT NULL,
	"discount_value" bigint NOT NULL,
	"max_discount_amount" bigint,
	"min_order_amount" bigint DEFAULT 0 NOT NULL,
	"applies_to" text DEFAULT 'all' NOT NULL,
	"usage_limit" integer,
	"used_count" integer DEFAULT 0 NOT NULL,
	"per_user_limit" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_public_promo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "discount_codes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "discount_redemptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"discount_code_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"order_id" integer,
	"discount_amount" bigint NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "favorites" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"listing_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listing_monthly_rental_stats" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"period_key" text NOT NULL,
	"approved_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listing_specs" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"label" text NOT NULL,
	"value" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"owner_id" integer NOT NULL,
	"category_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"city" text NOT NULL,
	"neighborhood" text NOT NULL,
	"latitude" real,
	"longitude" real,
	"brand" text,
	"model" text,
	"condition" text DEFAULT 'در حد نو' NOT NULL,
	"price_daily" bigint NOT NULL,
	"price_weekly" bigint,
	"price_monthly" bigint,
	"deposit" bigint DEFAULT 0 NOT NULL,
	"min_days" integer DEFAULT 1 NOT NULL,
	"max_days" integer DEFAULT 30 NOT NULL,
	"delivery_available" boolean DEFAULT false NOT NULL,
	"pickup_available" boolean DEFAULT true NOT NULL,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"has_video" boolean DEFAULT false NOT NULL,
	"art_type" text DEFAULT 'camera' NOT NULL,
	"rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"required_docs" text DEFAULT 'کارت ملی هوشمند' NOT NULL,
	"cancellation_policy" text DEFAULT 'لغو رایگان تا ۲۴ ساعت قبل از تحویل' NOT NULL,
	"rating" real DEFAULT 5 NOT NULL,
	"review_count" integer DEFAULT 0 NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"recommended" boolean DEFAULT false NOT NULL,
	"is_new" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"unavailable_days" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"guarantee_type" text DEFAULT 'ودیعه نقدی' NOT NULL,
	"late_fee_multiplier" real DEFAULT 1.5 NOT NULL,
	"item_declared_value" bigint DEFAULT 0 NOT NULL,
	"is_urgent" boolean DEFAULT false NOT NULL,
	"urgent_until" timestamp,
	"laddered_at" timestamp,
	"ladder_count" integer DEFAULT 0 NOT NULL,
	"pelle_until" timestamp,
	"expiry_reminder_sent_at" timestamp,
	"expires_at" timestamp,
	"listing_fee_amount" bigint DEFAULT 0 NOT NULL,
	"payment_status" text DEFAULT 'paid' NOT NULL,
	"rejection_reason" text,
	"reviewed_at" timestamp,
	"reviewed_by_user_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "listings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"conversation_id" integer NOT NULL,
	"sender_id" integer NOT NULL,
	"text" text,
	"image_url" text,
	"is_rental_shortcut" boolean DEFAULT false NOT NULL,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monetization_settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"item_listing_fee" bigint DEFAULT 35000 NOT NULL,
	"short_stay_listing_fee" bigint DEFAULT 90000 NOT NULL,
	"long_term_listing_fee" bigint DEFAULT 120000 NOT NULL,
	"ladder_fee" bigint DEFAULT 25000 NOT NULL,
	"pelle_fee" bigint DEFAULT 65000 NOT NULL,
	"pelle_days" integer DEFAULT 5 NOT NULL,
	"urgent_fee" bigint DEFAULT 45000 NOT NULL,
	"renew_fee" bigint DEFAULT 30000 NOT NULL,
	"pro_package_price" bigint DEFAULT 290000 NOT NULL,
	"agency_package_price" bigint DEFAULT 690000 NOT NULL,
	"listing_validity_days" integer DEFAULT 30 NOT NULL,
	"reminder_days_before_expiry" integer DEFAULT 3 NOT NULL,
	"sms_notifications_enabled" boolean DEFAULT false NOT NULL,
	"welcome_credit_amount" integer DEFAULT 0 NOT NULL,
	"first_listing_free" boolean DEFAULT false NOT NULL,
	"free_listing_days" integer DEFAULT 30 NOT NULL,
	"free_listing_max_count" integer DEFAULT 0 NOT NULL,
	"free_pelle_days" integer DEFAULT 365 NOT NULL,
	"free_pelle_per_listing_count" integer DEFAULT 1 NOT NULL,
	"free_ladder_days" integer DEFAULT 365 NOT NULL,
	"free_ladder_count" integer DEFAULT 0 NOT NULL,
	"free_urgent_days" integer DEFAULT 365 NOT NULL,
	"free_urgent_count" integer DEFAULT 0 NOT NULL,
	"free_renew_days" integer DEFAULT 365 NOT NULL,
	"free_renew_count" integer DEFAULT 0 NOT NULL,
	"free_approved_rentals_per_month" integer DEFAULT 5 NOT NULL,
	"rental_commission_percent" real DEFAULT 3 NOT NULL,
	"require_payment_before_publish" boolean DEFAULT true NOT NULL,
	"require_admin_approval" boolean DEFAULT true NOT NULL,
	"auto_approve_verified_users" boolean DEFAULT false NOT NULL,
	"auto_pause_report_threshold" integer DEFAULT 3 NOT NULL,
	"banned_keywords" text DEFAULT '' NOT NULL,
	"gateway_mode" text DEFAULT 'manual' NOT NULL,
	"manual_card_number" text DEFAULT '' NOT NULL,
	"manual_account_owner" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"type" text DEFAULT 'system' NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_codes" (
	"id" serial PRIMARY KEY NOT NULL,
	"phone" text NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"consumed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_code" text NOT NULL,
	"user_id" integer NOT NULL,
	"listing_id" integer,
	"rental_request_id" integer,
	"order_type" text NOT NULL,
	"amount" bigint NOT NULL,
	"discount_amount" bigint DEFAULT 0 NOT NULL,
	"coupon_code" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"payment_method" text DEFAULT 'manual_card' NOT NULL,
	"tracking_ref" text,
	"payer_card_last4" text,
	"payer_name" text,
	"receipt_image_url" text,
	"tracking_attempts" integer DEFAULT 0 NOT NULL,
	"admin_note" text,
	"paid_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "payment_orders_order_code_unique" UNIQUE("order_code")
);
--> statement-breakpoint
CREATE TABLE "rate_limit_hits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"reset_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rental_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"renter_id" integer NOT NULL,
	"owner_id" integer NOT NULL,
	"start_date_label" text NOT NULL,
	"end_date_label" text NOT NULL,
	"days" integer NOT NULL,
	"rental_fee" bigint NOT NULL,
	"service_fee" bigint DEFAULT 0 NOT NULL,
	"deposit" bigint DEFAULT 0 NOT NULL,
	"total_estimated" bigint NOT NULL,
	"status" text DEFAULT 'در انتظار تایید' NOT NULL,
	"notes" text,
	"contract_code" text,
	"guarantee_note" text,
	"late_fee_per_day" bigint DEFAULT 0 NOT NULL,
	"handover_photos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"handover_note" text,
	"handover_confirmed_by_owner" boolean DEFAULT false NOT NULL,
	"handover_confirmed_by_renter" boolean DEFAULT false NOT NULL,
	"handover_confirmed_at" timestamp,
	"return_photos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"return_note" text,
	"return_confirmed_by_owner" boolean DEFAULT false NOT NULL,
	"return_confirmed_by_renter" boolean DEFAULT false NOT NULL,
	"return_confirmed_at" timestamp,
	"extension_requested_days" integer,
	"extension_status" text DEFAULT 'none' NOT NULL,
	"reminder_sent" boolean DEFAULT false NOT NULL,
	"approved_at" timestamp,
	"commission_amount" bigint DEFAULT 0 NOT NULL,
	"commission_status" text DEFAULT 'none' NOT NULL,
	"commission_order_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "renter_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_id" integer NOT NULL,
	"renter_id" integer NOT NULL,
	"owner_id" integer NOT NULL,
	"rating" real NOT NULL,
	"on_time_return" boolean DEFAULT true NOT NULL,
	"item_condition_ok" boolean DEFAULT true NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"author_id" integer,
	"author_name" text NOT NULL,
	"author_initials" text DEFAULT 'کا' NOT NULL,
	"rating" real NOT NULL,
	"comment" text NOT NULL,
	"verified_rental" boolean DEFAULT false NOT NULL,
	"date_label" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "safety_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"reporter_id" integer,
	"report_type" text NOT NULL,
	"target_ref" text,
	"description" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_guides" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"category_label" text DEFAULT 'راهنمای اجاره' NOT NULL,
	"read_time" text DEFAULT '۳ دقیقه مطالعه' NOT NULL,
	"summary" text NOT NULL,
	"search_category_id" text,
	"sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "site_guides_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "site_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"section" text DEFAULT 'terms' NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"hero_title" text DEFAULT 'هر چیزی که نیاز داری، لازم نیست بخری؛ اجاره کن!' NOT NULL,
	"hero_subtitle" text DEFAULT 'دوربین حرفه‌ای، ابزار تخصصی، خودرو یا اقامتگاه را مستقیماً از مالکان واقعی با شفافیت کامل در اجاره‌بها و ودیعه قابل بازگشت اجاره کنید.' NOT NULL,
	"announcement_text" text DEFAULT '' NOT NULL,
	"announcement_enabled" boolean DEFAULT false NOT NULL,
	"support_email" text DEFAULT 'mehdi.kharazi.asl67@gmail.com' NOT NULL,
	"support_phone" text DEFAULT '' NOT NULL,
	"support_hours" text DEFAULT 'شنبه تا پنج‌شنبه، ساعت ۹ تا ۲۰' NOT NULL,
	"footer_about" text DEFAULT 'پلتفرم آنلاین اجاره کالا، تجهیزات تخصصی و املاک در ایران. بدون کارمزد از اجاره‌گیرنده، با شفافیت کامل در نمایش قیمت و ودیعه و ۵ لایه امنیت تحویل.' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sms_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"listing_id" integer,
	"phone" text NOT NULL,
	"event_type" text NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'queued_not_configured' NOT NULL,
	"provider_detail" text,
	"pattern_text" text,
	"body_env" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"token_hash" text NOT NULL,
	"user_agent" text,
	"expires_at" timestamp NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"revoked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"full_name" text NOT NULL,
	"avatar_initials" text DEFAULT 'کا' NOT NULL,
	"avatar_bg" text DEFAULT 'bg-teal-700' NOT NULL,
	"city" text DEFAULT 'تهران' NOT NULL,
	"role" text DEFAULT 'renter' NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"verification_note" text,
	"response_time" text DEFAULT 'کمتر از ۱ ساعت' NOT NULL,
	"member_since" text DEFAULT 'دی ۱۴۰۵' NOT NULL,
	"completed_rentals" integer DEFAULT 0 NOT NULL,
	"national_code" text,
	"bank_card_last4" text,
	"kyc_status" text DEFAULT 'unverified' NOT NULL,
	"is_blacklisted" boolean DEFAULT false NOT NULL,
	"blacklist_reason" text,
	"renter_rating" real DEFAULT 5 NOT NULL,
	"renter_review_count" integer DEFAULT 0 NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"monetization_plan" text DEFAULT 'free' NOT NULL,
	"plan_expires_at" timestamp,
	"ad_credit_balance" integer DEFAULT 0 NOT NULL,
	"sms_opt_in" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
ALTER TABLE "blacklist_entries" ADD CONSTRAINT "blacklist_entries_added_by_user_id_users_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_renter_id_users_id_fk" FOREIGN KEY ("renter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_redemptions" ADD CONSTRAINT "discount_redemptions_order_id_payment_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."payment_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_monthly_rental_stats" ADD CONSTRAINT "listing_monthly_rental_stats_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_specs" ADD CONSTRAINT "listing_specs_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_rental_request_id_rental_requests_id_fk" FOREIGN KEY ("rental_request_id") REFERENCES "public"."rental_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_requests" ADD CONSTRAINT "rental_requests_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_requests" ADD CONSTRAINT "rental_requests_renter_id_users_id_fk" FOREIGN KEY ("renter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rental_requests" ADD CONSTRAINT "rental_requests_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renter_reviews" ADD CONSTRAINT "renter_reviews_request_id_rental_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."rental_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renter_reviews" ADD CONSTRAINT "renter_reviews_renter_id_users_id_fk" FOREIGN KEY ("renter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renter_reviews" ADD CONSTRAINT "renter_reviews_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "safety_reports" ADD CONSTRAINT "safety_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_logs" ADD CONSTRAINT "sms_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_logs" ADD CONSTRAINT "sms_logs_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blacklist_phone_idx" ON "blacklist_entries" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "blacklist_national_code_idx" ON "blacklist_entries" USING btree ("national_code");--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_unique_idx" ON "conversations" USING btree ("listing_id","renter_id","owner_id");--> statement-breakpoint
CREATE INDEX "conversations_renter_idx" ON "conversations" USING btree ("renter_id");--> statement-breakpoint
CREATE INDEX "conversations_owner_idx" ON "conversations" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "discount_redemptions_code_user_idx" ON "discount_redemptions" USING btree ("discount_code_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "favorites_user_listing_idx" ON "favorites" USING btree ("user_id","listing_id");--> statement-breakpoint
CREATE INDEX "favorites_listing_idx" ON "favorites" USING btree ("listing_id");--> statement-breakpoint
CREATE UNIQUE INDEX "listing_monthly_rental_stats_listing_period_idx" ON "listing_monthly_rental_stats" USING btree ("listing_id","period_key");--> statement-breakpoint
CREATE INDEX "listing_monthly_rental_stats_period_idx" ON "listing_monthly_rental_stats" USING btree ("period_key");--> statement-breakpoint
CREATE INDEX "listing_specs_listing_idx" ON "listing_specs" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "listings_status_expires_idx" ON "listings" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "listings_owner_idx" ON "listings" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "listings_status_category_idx" ON "listings" USING btree ("status","category_id");--> statement-breakpoint
CREATE INDEX "messages_conversation_created_idx" ON "messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "messages_conversation_read_idx" ON "messages" USING btree ("conversation_id","read_at");--> statement-breakpoint
CREATE INDEX "notifications_user_read_idx" ON "notifications" USING btree ("user_id","read");--> statement-breakpoint
CREATE INDEX "notifications_user_created_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "otp_codes_phone_consumed_idx" ON "otp_codes" USING btree ("phone","consumed","expires_at");--> statement-breakpoint
CREATE INDEX "payment_orders_user_created_idx" ON "payment_orders" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "payment_orders_status_created_idx" ON "payment_orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "payment_orders_listing_idx" ON "payment_orders" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "payment_orders_rental_request_idx" ON "payment_orders" USING btree ("rental_request_id");--> statement-breakpoint
CREATE INDEX "rate_limit_hits_reset_at_idx" ON "rate_limit_hits" USING btree ("reset_at");--> statement-breakpoint
CREATE INDEX "rental_requests_listing_idx" ON "rental_requests" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "rental_requests_renter_idx" ON "rental_requests" USING btree ("renter_id");--> statement-breakpoint
CREATE INDEX "rental_requests_owner_idx" ON "rental_requests" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "rental_requests_status_created_idx" ON "rental_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "renter_reviews_request_idx" ON "renter_reviews" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "renter_reviews_renter_idx" ON "renter_reviews" USING btree ("renter_id");--> statement-breakpoint
CREATE INDEX "renter_reviews_owner_idx" ON "renter_reviews" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "reviews_listing_idx" ON "reviews" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "reviews_author_idx" ON "reviews" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "safety_reports_status_created_idx" ON "safety_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "sms_logs_created_idx" ON "sms_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "sms_logs_user_created_idx" ON "sms_logs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_sessions_token_hash_idx" ON "user_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "user_sessions_user_expires_idx" ON "user_sessions" USING btree ("user_id","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_phone_idx" ON "users" USING btree ("phone");