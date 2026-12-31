CREATE INDEX "listings_status_created_idx" ON "listings" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "listings_status_ladder_idx" ON "listings" USING btree ("status","laddered_at");--> statement-breakpoint
CREATE INDEX "listings_status_price_idx" ON "listings" USING btree ("status","price_daily");--> statement-breakpoint
CREATE INDEX "listings_status_city_idx" ON "listings" USING btree ("status","city");--> statement-breakpoint
CREATE INDEX "rental_requests_owner_status_approved_idx" ON "rental_requests" USING btree ("owner_id","status","approved_at");--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "listings_title_trgm_idx" ON "listings" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "listings_description_trgm_idx" ON "listings" USING gin ("description" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "listings_city_trgm_idx" ON "listings" USING gin ("city" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "listings_neighborhood_trgm_idx" ON "listings" USING gin ("neighborhood" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "listings_brand_trgm_idx" ON "listings" USING gin ("brand" gin_trgm_ops);
