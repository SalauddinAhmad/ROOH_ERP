ALTER TABLE "money_entries" ADD COLUMN "campus" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "qty" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "received_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "sub_head" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "expense_type" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "payee" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX "login_attempts_ip_idx" ON "login_attempts" USING btree ("ip","at");--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_qty_ck" CHECK ("money_entries"."qty" > 0);