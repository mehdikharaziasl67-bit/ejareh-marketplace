ALTER TABLE "monetization_settings" ALTER COLUMN "item_listing_fee" SET DEFAULT 30000;--> statement-breakpoint
ALTER TABLE "monetization_settings" ALTER COLUMN "short_stay_listing_fee" SET DEFAULT 30000;--> statement-breakpoint
ALTER TABLE "monetization_settings" ALTER COLUMN "long_term_listing_fee" SET DEFAULT 50000;--> statement-breakpoint
ALTER TABLE "monetization_settings" ALTER COLUMN "rental_commission_percent" SET DEFAULT 5;--> statement-breakpoint
ALTER TABLE "monetization_settings" ADD COLUMN "pro_package_listings" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "monetization_settings" ADD COLUMN "agency_package_listings" integer DEFAULT 35 NOT NULL;--> statement-breakpoint
ALTER TABLE "monetization_settings" ADD COLUMN "renter_commission_percent" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "monetization_settings" ADD COLUMN "pro_commission_percent" real;--> statement-breakpoint
ALTER TABLE "monetization_settings" ADD COLUMN "agency_commission_percent" real;--> statement-breakpoint
ALTER TABLE "rental_requests" ADD COLUMN "commission_percent" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "rental_requests" ADD COLUMN "renter_commission_amount" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "rental_requests" ADD COLUMN "renter_commission_percent" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "rental_requests" ADD COLUMN "renter_commission_order_id" integer;--> statement-breakpoint
UPDATE "monetization_settings" SET "item_listing_fee" = 30000 WHERE "item_listing_fee" = 35000;--> statement-breakpoint
UPDATE "monetization_settings" SET "short_stay_listing_fee" = 30000 WHERE "short_stay_listing_fee" = 90000;--> statement-breakpoint
UPDATE "monetization_settings" SET "long_term_listing_fee" = 50000 WHERE "long_term_listing_fee" = 120000;--> statement-breakpoint
UPDATE "monetization_settings" SET "rental_commission_percent" = 5 WHERE "rental_commission_percent" = 3;
