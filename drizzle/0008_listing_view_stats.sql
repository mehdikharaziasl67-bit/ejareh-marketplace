CREATE TABLE "listing_views" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"viewer_key" text NOT NULL,
	"view_date" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "listing_views" ADD CONSTRAINT "listing_views_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "listing_views_dedup_idx" ON "listing_views" USING btree ("listing_id","viewer_key","view_date");--> statement-breakpoint
CREATE INDEX "listing_views_listing_date_idx" ON "listing_views" USING btree ("listing_id","view_date");