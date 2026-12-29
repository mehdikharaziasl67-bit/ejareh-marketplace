ALTER TABLE "monetization_settings" ALTER COLUMN "free_listing_max_count" SET DEFAULT 1;--> statement-breakpoint
ALTER TABLE "monetization_settings" ALTER COLUMN "free_renew_count" SET DEFAULT 1;--> statement-breakpoint
UPDATE "monetization_settings" SET "free_listing_max_count" = 1, "free_renew_count" = 1 WHERE "id" = 1 AND "free_listing_max_count" = 0 AND "free_renew_count" = 0;
