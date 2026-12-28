ALTER TABLE "monetization_settings" ALTER COLUMN "reminder_days_before_expiry" SET DEFAULT 4;--statement-breakpoint
UPDATE "monetization_settings" SET "reminder_days_before_expiry" = 4 WHERE "reminder_days_before_expiry" = 3;
