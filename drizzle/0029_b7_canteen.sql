CREATE TABLE "canteen_items" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"cost" numeric(12, 2) NOT NULL,
	"stock" integer DEFAULT 0 NOT NULL,
	"reorder" integer DEFAULT 0 NOT NULL,
	"allergens" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_items_price_ck" CHECK ("canteen_items"."price" > 0),
	CONSTRAINT "canteen_items_cost_ck" CHECK ("canteen_items"."cost" >= 0),
	CONSTRAINT "canteen_items_stock_ck" CHECK ("canteen_items"."stock" >= 0),
	CONSTRAINT "canteen_items_reorder_ck" CHECK ("canteen_items"."reorder" >= 0)
);
--> statement-breakpoint
CREATE TABLE "canteen_refunds" (
	"id" text PRIMARY KEY NOT NULL,
	"sale_id" text NOT NULL,
	"reason" text NOT NULL,
	"restock" boolean NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"requested_by" text NOT NULL,
	"decided_by" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "canteen_refunds_status_ck" CHECK ("canteen_refunds"."status" in ('Pending','Approved','Rejected')),
	CONSTRAINT "canteen_refunds_decided_ck" CHECK (("canteen_refunds"."status" = 'Pending' and "canteen_refunds"."decided_by" is null) or ("canteen_refunds"."status" <> 'Pending' and "canteen_refunds"."decided_by" is not null)),
	CONSTRAINT "canteen_refunds_maker_checker_ck" CHECK ("canteen_refunds"."decided_by" is null or "canteen_refunds"."decided_by" <> "canteen_refunds"."requested_by")
);
--> statement-breakpoint
CREATE TABLE "canteen_sale_lines" (
	"sale_id" text NOT NULL,
	"item_id" text NOT NULL,
	"name" text NOT NULL,
	"qty" integer NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"cost" numeric(12, 2) NOT NULL,
	CONSTRAINT "canteen_sale_lines_sale_id_item_id_pk" PRIMARY KEY("sale_id","item_id"),
	CONSTRAINT "canteen_sale_lines_qty_ck" CHECK ("canteen_sale_lines"."qty" > 0)
);
--> statement-breakpoint
CREATE TABLE "canteen_sales" (
	"id" text PRIMARY KEY NOT NULL,
	"idempotency_key" text NOT NULL,
	"day" date NOT NULL,
	"person_id" text DEFAULT '' NOT NULL,
	"student_id" text,
	"mode" text NOT NULL,
	"total" numeric(12, 2) NOT NULL,
	"tendered" numeric(12, 2) NOT NULL,
	"change" numeric(12, 2) DEFAULT '0' NOT NULL,
	"refunded" boolean DEFAULT false NOT NULL,
	"by_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_sales_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "canteen_sales_mode_ck" CHECK ("canteen_sales"."mode" in ('Cash','Wallet')),
	CONSTRAINT "canteen_sales_total_ck" CHECK ("canteen_sales"."total" > 0),
	CONSTRAINT "canteen_sales_tendered_ck" CHECK ("canteen_sales"."tendered" >= "canteen_sales"."total" and "canteen_sales"."change" >= 0)
);
--> statement-breakpoint
CREATE TABLE "canteen_stock_moves" (
	"id" text PRIMARY KEY NOT NULL,
	"item_id" text NOT NULL,
	"qty" integer NOT NULL,
	"kind" text NOT NULL,
	"ref" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_stock_moves_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "canteen_stock_moves_kind_ck" CHECK ("canteen_stock_moves"."kind" in ('Receive','Waste','Count','Sale','Refund'))
);
--> statement-breakpoint
CREATE TABLE "canteen_wallet_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"person_id" text NOT NULL,
	"kind" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"ref" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_wallet_entries_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "canteen_wallet_entries_kind_ck" CHECK ("canteen_wallet_entries"."kind" in ('Recharge','Purchase','Refund')),
	CONSTRAINT "canteen_wallet_entries_sign_ck" CHECK (("canteen_wallet_entries"."kind" = 'Purchase' and "canteen_wallet_entries"."amount" < 0) or ("canteen_wallet_entries"."kind" <> 'Purchase' and "canteen_wallet_entries"."amount" > 0))
);
--> statement-breakpoint
CREATE TABLE "canteen_wallets" (
	"person_id" text PRIMARY KEY NOT NULL,
	"student_id" text,
	"balance" numeric(12, 2) DEFAULT '0' NOT NULL,
	"frozen" boolean DEFAULT false NOT NULL,
	"daily_limit" numeric(12, 2) DEFAULT '0' NOT NULL,
	"blocked_items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_wallets_balance_ck" CHECK ("canteen_wallets"."balance" >= 0),
	CONSTRAINT "canteen_wallets_limit_ck" CHECK ("canteen_wallets"."daily_limit" >= 0)
);
--> statement-breakpoint
ALTER TABLE "canteen_refunds" ADD CONSTRAINT "canteen_refunds_sale_id_canteen_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."canteen_sales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_refunds" ADD CONSTRAINT "canteen_refunds_requested_by_employees_employee_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_refunds" ADD CONSTRAINT "canteen_refunds_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_sale_lines" ADD CONSTRAINT "canteen_sale_lines_sale_id_canteen_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."canteen_sales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_sale_lines" ADD CONSTRAINT "canteen_sale_lines_item_id_canteen_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."canteen_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_sales" ADD CONSTRAINT "canteen_sales_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_stock_moves" ADD CONSTRAINT "canteen_stock_moves_item_id_canteen_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."canteen_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_stock_moves" ADD CONSTRAINT "canteen_stock_moves_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_wallet_entries" ADD CONSTRAINT "canteen_wallet_entries_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "canteen_items_name_uq" ON "canteen_items" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "canteen_refunds_open_sale_uq" ON "canteen_refunds" USING btree ("sale_id") WHERE "canteen_refunds"."status" <> 'Rejected';--> statement-breakpoint
CREATE INDEX "canteen_sales_person_day_idx" ON "canteen_sales" USING btree ("person_id","day");--> statement-breakpoint
CREATE INDEX "canteen_wallet_entries_person_idx" ON "canteen_wallet_entries" USING btree ("person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "canteen_wallet_recharge_ref_uq" ON "canteen_wallet_entries" USING btree (lower("ref")) WHERE "canteen_wallet_entries"."kind" = 'Recharge';
--> statement-breakpoint
CREATE TRIGGER "canteen_items_set_updated_at" BEFORE UPDATE ON "canteen_items" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();--> statement-breakpoint
CREATE TRIGGER "canteen_wallets_set_updated_at" BEFORE UPDATE ON "canteen_wallets" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();--> statement-breakpoint
-- Append-only: wallet ledger, stock moves and sale lines are never edited or deleted.
CREATE TRIGGER "canteen_wallet_entries_no_update_delete" BEFORE UPDATE OR DELETE ON "canteen_wallet_entries" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();--> statement-breakpoint
CREATE TRIGGER "canteen_wallet_entries_no_truncate" BEFORE TRUNCATE ON "canteen_wallet_entries" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();--> statement-breakpoint
CREATE TRIGGER "canteen_stock_moves_no_update_delete" BEFORE UPDATE OR DELETE ON "canteen_stock_moves" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();--> statement-breakpoint
CREATE TRIGGER "canteen_stock_moves_no_truncate" BEFORE TRUNCATE ON "canteen_stock_moves" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();--> statement-breakpoint
CREATE TRIGGER "canteen_sale_lines_no_update_delete" BEFORE UPDATE OR DELETE ON "canteen_sale_lines" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();--> statement-breakpoint
CREATE TRIGGER "canteen_sale_lines_no_truncate" BEFORE TRUNCATE ON "canteen_sale_lines" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
