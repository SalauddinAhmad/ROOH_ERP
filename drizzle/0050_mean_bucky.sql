DROP INDEX "ops_parties_kind_mobile_uq";--> statement-breakpoint
DROP INDEX "ops_products_name_uq";--> statement-breakpoint
DROP INDEX "ops_suppliers_name_uq";--> statement-breakpoint
ALTER TABLE "ops_parties" ADD COLUMN "delivery_address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ops_parties" ADD COLUMN "whatsapp" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ops_parties" ADD COLUMN "district" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ops_parties" ADD COLUMN "police_station" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ops_parties" ADD COLUMN "notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ops_parties" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ops_parties" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "ops_products" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ops_products" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "ops_suppliers" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ops_suppliers" ADD COLUMN "archived_by" text;--> statement-breakpoint
CREATE UNIQUE INDEX "ops_parties_kind_mobile_uq" ON "ops_parties" USING btree ("kind","mobile") WHERE "ops_parties"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ops_products_name_uq" ON "ops_products" USING btree (lower("name")) WHERE "ops_products"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ops_suppliers_name_uq" ON "ops_suppliers" USING btree (lower("name")) WHERE "ops_suppliers"."archived_at" is null;