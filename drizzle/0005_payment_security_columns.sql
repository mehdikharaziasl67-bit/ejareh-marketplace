ALTER TABLE "payment_orders" ADD COLUMN "gateway_authority" text;--> statement-breakpoint
ALTER TABLE "payment_orders" ADD COLUMN "gateway_ref_id" text;--> statement-breakpoint
ALTER TABLE "payment_orders" ADD COLUMN "receipt_image_hash" text;--> statement-breakpoint
CREATE INDEX "payment_orders_gateway_authority_idx" ON "payment_orders" USING btree ("gateway_authority");--> statement-breakpoint
CREATE INDEX "payment_orders_receipt_hash_idx" ON "payment_orders" USING btree ("receipt_image_hash");