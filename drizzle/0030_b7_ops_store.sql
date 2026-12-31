CREATE TABLE "ops_cs" (
	"id" text PRIMARY KEY NOT NULL,
	"req_id" text NOT NULL,
	"day" date NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"fingerprint" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"checked_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_cs_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "ops_cs_status_ck" CHECK ("ops_cs"."status" in ('Pending','Approved','Rejected')),
	CONSTRAINT "ops_cs_maker_checker_ck" CHECK ("ops_cs"."checked_by" is null or "ops_cs"."checked_by" <> "ops_cs"."by_id")
);

--> statement-breakpoint
CREATE TABLE "ops_cs_items" (
	"cs_id" text NOT NULL,
	"item_no" integer NOT NULL,
	"item" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"qty" integer NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"chosen_supplier_id" text NOT NULL,
	CONSTRAINT "ops_cs_items_cs_id_item_no_pk" PRIMARY KEY("cs_id","item_no"),
	CONSTRAINT "ops_cs_items_qty_ck" CHECK ("ops_cs_items"."qty" > 0)
);

--> statement-breakpoint
CREATE TABLE "ops_cs_quotes" (
	"cs_id" text NOT NULL,
	"item_no" integer NOT NULL,
	"quote_no" integer NOT NULL,
	"supplier_id" text NOT NULL,
	"brand" text DEFAULT '' NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"delivery" text DEFAULT '' NOT NULL,
	CONSTRAINT "ops_cs_quotes_cs_id_item_no_quote_no_pk" PRIMARY KEY("cs_id","item_no","quote_no"),
	CONSTRAINT "ops_cs_quotes_price_ck" CHECK ("ops_cs_quotes"."price" > 0)
);

--> statement-breakpoint
CREATE TABLE "ops_deal_lines" (
	"deal_id" text NOT NULL,
	"line_no" integer NOT NULL,
	"product_id" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"qty" integer NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"discount" numeric(12, 2) DEFAULT '0' NOT NULL,
	CONSTRAINT "ops_deal_lines_deal_id_line_no_pk" PRIMARY KEY("deal_id","line_no"),
	CONSTRAINT "ops_deal_lines_qty_ck" CHECK ("ops_deal_lines"."qty" > 0),
	CONSTRAINT "ops_deal_lines_price_ck" CHECK ("ops_deal_lines"."price" >= 0),
	CONSTRAINT "ops_deal_lines_discount_ck" CHECK ("ops_deal_lines"."discount" >= 0)
);

--> statement-breakpoint
CREATE TABLE "ops_deal_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"deal_id" text NOT NULL,
	"day" date NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"fingerprint" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_deal_payments_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "ops_deal_payments_amount_ck" CHECK ("ops_deal_payments"."amount" > 0)
);

--> statement-breakpoint
CREATE TABLE "ops_deals" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"party_id" text NOT NULL,
	"day" date NOT NULL,
	"extra_discount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"disc_type" text DEFAULT '৳' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"account" text NOT NULL,
	"fingerprint" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_deals_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "ops_deals_kind_ck" CHECK ("ops_deals"."kind" in ('Sale','Purchase')),
	CONSTRAINT "ops_deals_disc_ck" CHECK ("ops_deals"."disc_type" in ('৳','%')),
	CONSTRAINT "ops_deals_account_ck" CHECK ("ops_deals"."account" in ('Cash','Bank','Other')),
	CONSTRAINT "ops_deals_total_ck" CHECK ("ops_deals"."total" >= 0),
	CONSTRAINT "ops_deals_discount_ck" CHECK ("ops_deals"."extra_discount" >= 0)
);

--> statement-breakpoint
CREATE TABLE "ops_fr_lines" (
	"fr_id" text NOT NULL,
	"line_no" integer NOT NULL,
	"item" text NOT NULL,
	"campus" text DEFAULT '' NOT NULL,
	"supplier_id" text NOT NULL,
	"mop" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"remark" text DEFAULT '' NOT NULL,
	CONSTRAINT "ops_fr_lines_fr_id_line_no_pk" PRIMARY KEY("fr_id","line_no"),
	CONSTRAINT "ops_fr_lines_mop_ck" CHECK ("ops_fr_lines"."mop" in ('CASH','CHEQUE')),
	CONSTRAINT "ops_fr_lines_amount_ck" CHECK ("ops_fr_lines"."amount" > 0)
);

--> statement-breakpoint
CREATE TABLE "ops_frs" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"req_id" text NOT NULL,
	"po_id" text,
	"fr_id" text,
	"day" date NOT NULL,
	"expected" date NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"fingerprint" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"checked_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_frs_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "ops_frs_kind_ck" CHECK ("ops_frs"."kind" in ('FR','SP')),
	CONSTRAINT "ops_frs_status_ck" CHECK ("ops_frs"."status" in ('Pending','Approved','Rejected')),
	CONSTRAINT "ops_frs_links_ck" CHECK (("ops_frs"."kind" = 'FR' and "ops_frs"."po_id" is not null) or ("ops_frs"."kind" = 'SP' and "ops_frs"."fr_id" is not null)),
	CONSTRAINT "ops_frs_maker_checker_ck" CHECK ("ops_frs"."checked_by" is null or "ops_frs"."checked_by" <> "ops_frs"."by_id")
);

--> statement-breakpoint
CREATE TABLE "ops_parties" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"mobile" text NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_parties_kind_ck" CHECK ("ops_parties"."kind" in ('Customer','Vendor')),
	CONSTRAINT "ops_parties_mobile_ck" CHECK ("ops_parties"."mobile" ~ '^01[0-9]{9}$')
);

--> statement-breakpoint
CREATE TABLE "ops_po_lines" (
	"po_id" text NOT NULL,
	"line_no" integer NOT NULL,
	"item" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"brand" text DEFAULT '' NOT NULL,
	"qty" integer NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	CONSTRAINT "ops_po_lines_po_id_line_no_pk" PRIMARY KEY("po_id","line_no"),
	CONSTRAINT "ops_po_lines_qty_ck" CHECK ("ops_po_lines"."qty" > 0),
	CONSTRAINT "ops_po_lines_amount_ck" CHECK ("ops_po_lines"."amount" > 0)
);

--> statement-breakpoint
CREATE TABLE "ops_pos" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"day" date NOT NULL,
	"cs_id" text NOT NULL,
	"req_id" text NOT NULL,
	"supplier_id" text NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"poc" text DEFAULT '' NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"vat_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"tax_pct" numeric(5, 2) DEFAULT '0' NOT NULL,
	"terms" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Open' NOT NULL,
	"fingerprint" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_pos_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "ops_pos_type_ck" CHECK ("ops_pos"."type" in ('Purchase Order','Work Order')),
	CONSTRAINT "ops_pos_status_ck" CHECK ("ops_pos"."status" in ('Open','Received','Closed')),
	CONSTRAINT "ops_pos_dates_ck" CHECK ("ops_pos"."end_date" >= "ops_pos"."start_date"),
	CONSTRAINT "ops_pos_vat_ck" CHECK ("ops_pos"."vat_pct" between 0 and 50),
	CONSTRAINT "ops_pos_tax_ck" CHECK ("ops_pos"."tax_pct" between 0 and 50)
);

--> statement-breakpoint
CREATE TABLE "ops_products" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"qty" integer DEFAULT 0 NOT NULL,
	"buy" numeric(12, 2) DEFAULT '0' NOT NULL,
	"sell" numeric(12, 2) DEFAULT '0' NOT NULL,
	"reorder" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_products_qty_ck" CHECK ("ops_products"."qty" >= 0),
	CONSTRAINT "ops_products_buy_ck" CHECK ("ops_products"."buy" >= 0),
	CONSTRAINT "ops_products_sell_ck" CHECK ("ops_products"."sell" >= 0),
	CONSTRAINT "ops_products_reorder_ck" CHECK ("ops_products"."reorder" >= 0)
);

--> statement-breakpoint
CREATE TABLE "ops_requisition_lines" (
	"req_id" text NOT NULL,
	"line_no" integer NOT NULL,
	"item" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"qty" integer NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	CONSTRAINT "ops_requisition_lines_req_id_line_no_pk" PRIMARY KEY("req_id","line_no"),
	CONSTRAINT "ops_requisition_lines_qty_ck" CHECK ("ops_requisition_lines"."qty" > 0)
);

--> statement-breakpoint
CREATE TABLE "ops_requisitions" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"requester" text NOT NULL,
	"designation" text DEFAULT '' NOT NULL,
	"campus" text DEFAULT '' NOT NULL,
	"location" text NOT NULL,
	"priority" text NOT NULL,
	"expected" date NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"created_on" date NOT NULL,
	"fingerprint" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"checked_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_requisitions_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "ops_requisitions_type_ck" CHECK ("ops_requisitions"."type" in ('Academic','Admin')),
	CONSTRAINT "ops_requisitions_priority_ck" CHECK ("ops_requisitions"."priority" in ('Urgent','Regular')),
	CONSTRAINT "ops_requisitions_status_ck" CHECK ("ops_requisitions"."status" in ('Pending','Approved','Rejected','CS Done','Ordered','Closed')),
	CONSTRAINT "ops_requisitions_maker_checker_ck" CHECK ("ops_requisitions"."checked_by" is null or "ops_requisitions"."checked_by" <> "ops_requisitions"."by_id")
);

--> statement-breakpoint
CREATE TABLE "ops_stock_moves" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"qty" integer NOT NULL,
	"kind" text NOT NULL,
	"ref" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_stock_moves_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "ops_stock_moves_qty_ck" CHECK ("ops_stock_moves"."qty" <> 0),
	CONSTRAINT "ops_stock_moves_kind_ck" CHECK ("ops_stock_moves"."kind" in ('Sale','Purchase'))
);

--> statement-breakpoint
CREATE TABLE "ops_suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"category" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"poc" text DEFAULT '' NOT NULL,
	"poc_phone" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ops_suppliers_phone_ck" CHECK ("ops_suppliers"."phone" ~ '^01[0-9]{9}$')
);

--> statement-breakpoint
ALTER TABLE "ops_cs" ADD CONSTRAINT "ops_cs_req_id_ops_requisitions_id_fk" FOREIGN KEY ("req_id") REFERENCES "public"."ops_requisitions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_cs" ADD CONSTRAINT "ops_cs_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_cs" ADD CONSTRAINT "ops_cs_checked_by_employees_employee_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_cs_items" ADD CONSTRAINT "ops_cs_items_cs_id_ops_cs_id_fk" FOREIGN KEY ("cs_id") REFERENCES "public"."ops_cs"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_cs_items" ADD CONSTRAINT "ops_cs_items_chosen_supplier_id_ops_suppliers_id_fk" FOREIGN KEY ("chosen_supplier_id") REFERENCES "public"."ops_suppliers"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_cs_quotes" ADD CONSTRAINT "ops_cs_quotes_supplier_id_ops_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."ops_suppliers"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_deal_lines" ADD CONSTRAINT "ops_deal_lines_deal_id_ops_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."ops_deals"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_deal_lines" ADD CONSTRAINT "ops_deal_lines_product_id_ops_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."ops_products"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_deal_payments" ADD CONSTRAINT "ops_deal_payments_deal_id_ops_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."ops_deals"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_deal_payments" ADD CONSTRAINT "ops_deal_payments_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_deals" ADD CONSTRAINT "ops_deals_party_id_ops_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."ops_parties"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_deals" ADD CONSTRAINT "ops_deals_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_fr_lines" ADD CONSTRAINT "ops_fr_lines_fr_id_ops_frs_id_fk" FOREIGN KEY ("fr_id") REFERENCES "public"."ops_frs"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_fr_lines" ADD CONSTRAINT "ops_fr_lines_supplier_id_ops_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."ops_suppliers"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_frs" ADD CONSTRAINT "ops_frs_req_id_ops_requisitions_id_fk" FOREIGN KEY ("req_id") REFERENCES "public"."ops_requisitions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_frs" ADD CONSTRAINT "ops_frs_po_id_ops_pos_id_fk" FOREIGN KEY ("po_id") REFERENCES "public"."ops_pos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_frs" ADD CONSTRAINT "ops_frs_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_frs" ADD CONSTRAINT "ops_frs_checked_by_employees_employee_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_po_lines" ADD CONSTRAINT "ops_po_lines_po_id_ops_pos_id_fk" FOREIGN KEY ("po_id") REFERENCES "public"."ops_pos"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_pos" ADD CONSTRAINT "ops_pos_cs_id_ops_cs_id_fk" FOREIGN KEY ("cs_id") REFERENCES "public"."ops_cs"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_pos" ADD CONSTRAINT "ops_pos_req_id_ops_requisitions_id_fk" FOREIGN KEY ("req_id") REFERENCES "public"."ops_requisitions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_pos" ADD CONSTRAINT "ops_pos_supplier_id_ops_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."ops_suppliers"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_pos" ADD CONSTRAINT "ops_pos_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_requisition_lines" ADD CONSTRAINT "ops_requisition_lines_req_id_ops_requisitions_id_fk" FOREIGN KEY ("req_id") REFERENCES "public"."ops_requisitions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_requisitions" ADD CONSTRAINT "ops_requisitions_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_requisitions" ADD CONSTRAINT "ops_requisitions_checked_by_employees_employee_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_stock_moves" ADD CONSTRAINT "ops_stock_moves_product_id_ops_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."ops_products"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ops_stock_moves" ADD CONSTRAINT "ops_stock_moves_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "ops_cs_open_req_uq" ON "ops_cs" USING btree ("req_id") WHERE "ops_cs"."status" <> 'Rejected';
--> statement-breakpoint
CREATE UNIQUE INDEX "ops_cs_quotes_supplier_uq" ON "ops_cs_quotes" USING btree ("cs_id","item_no","supplier_id");
--> statement-breakpoint
CREATE INDEX "ops_deal_payments_deal_idx" ON "ops_deal_payments" USING btree ("deal_id");
--> statement-breakpoint
CREATE INDEX "ops_deals_day_idx" ON "ops_deals" USING btree ("day");
--> statement-breakpoint
CREATE UNIQUE INDEX "ops_parties_kind_mobile_uq" ON "ops_parties" USING btree ("kind","mobile");
--> statement-breakpoint
CREATE UNIQUE INDEX "ops_products_name_uq" ON "ops_products" USING btree (lower("name"));
--> statement-breakpoint
CREATE INDEX "ops_stock_moves_product_idx" ON "ops_stock_moves" USING btree ("product_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "ops_suppliers_name_uq" ON "ops_suppliers" USING btree (lower("name"));
--> statement-breakpoint
CREATE TRIGGER "ops_parties_set_updated_at" BEFORE UPDATE ON "ops_parties" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "ops_suppliers_set_updated_at" BEFORE UPDATE ON "ops_suppliers" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "ops_products_set_updated_at" BEFORE UPDATE ON "ops_products" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "ops_requisitions_set_updated_at" BEFORE UPDATE ON "ops_requisitions" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "ops_cs_set_updated_at" BEFORE UPDATE ON "ops_cs" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "ops_pos_set_updated_at" BEFORE UPDATE ON "ops_pos" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "ops_frs_set_updated_at" BEFORE UPDATE ON "ops_frs" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Append-only: deal lines and payments, stock moves, procurement lines and CS items/quotes are never edited or deleted.
--> statement-breakpoint
CREATE TRIGGER "ops_deal_lines_no_update_delete" BEFORE UPDATE OR DELETE ON "ops_deal_lines" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_deal_lines_no_truncate" BEFORE TRUNCATE ON "ops_deal_lines" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_deal_payments_no_update_delete" BEFORE UPDATE OR DELETE ON "ops_deal_payments" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_deal_payments_no_truncate" BEFORE TRUNCATE ON "ops_deal_payments" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_stock_moves_no_update_delete" BEFORE UPDATE OR DELETE ON "ops_stock_moves" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_stock_moves_no_truncate" BEFORE TRUNCATE ON "ops_stock_moves" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_requisition_lines_no_update_delete" BEFORE UPDATE OR DELETE ON "ops_requisition_lines" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_requisition_lines_no_truncate" BEFORE TRUNCATE ON "ops_requisition_lines" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_cs_items_no_update_delete" BEFORE UPDATE OR DELETE ON "ops_cs_items" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_cs_items_no_truncate" BEFORE TRUNCATE ON "ops_cs_items" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_cs_quotes_no_update_delete" BEFORE UPDATE OR DELETE ON "ops_cs_quotes" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_cs_quotes_no_truncate" BEFORE TRUNCATE ON "ops_cs_quotes" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_po_lines_no_update_delete" BEFORE UPDATE OR DELETE ON "ops_po_lines" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_po_lines_no_truncate" BEFORE TRUNCATE ON "ops_po_lines" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_fr_lines_no_update_delete" BEFORE UPDATE OR DELETE ON "ops_fr_lines" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "ops_fr_lines_no_truncate" BEFORE TRUNCATE ON "ops_fr_lines" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
