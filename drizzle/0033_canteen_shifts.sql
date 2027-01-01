CREATE TABLE "canteen_shifts" (
	"id" text PRIMARY KEY NOT NULL,
	"cashier_id" text NOT NULL,
	"opening" numeric(12, 2) NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"open_key" text NOT NULL,
	"closed_at" timestamp with time zone,
	"counted" numeric(12, 2),
	"expected" numeric(12, 2),
	"difference" numeric(12, 2),
	"note" text DEFAULT '' NOT NULL,
	"close_key" text,
	"settlement_status" text DEFAULT 'None' NOT NULL,
	"settlement_ref" text,
	"settlement_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_shifts_open_key_unique" UNIQUE("open_key"),
	CONSTRAINT "canteen_shifts_close_key_unique" UNIQUE("close_key"),
	CONSTRAINT "canteen_shifts_opening_ck" CHECK ("canteen_shifts"."opening" >= 0),
	CONSTRAINT "canteen_shifts_closed_ck" CHECK (("canteen_shifts"."closed_at" is null and "canteen_shifts"."counted" is null and "canteen_shifts"."expected" is null and "canteen_shifts"."difference" is null) or ("canteen_shifts"."closed_at" is not null and "canteen_shifts"."counted" is not null and "canteen_shifts"."difference" is not null and "canteen_shifts"."counted" >= 0 and "canteen_shifts"."expected" is not null and "canteen_shifts"."difference" = "canteen_shifts"."counted" - "canteen_shifts"."expected")),
	CONSTRAINT "canteen_shifts_note_ck" CHECK (coalesce("canteen_shifts"."difference", 0) = 0 or "canteen_shifts"."note" <> ''),
	CONSTRAINT "canteen_shifts_settlement_ck" CHECK ("canteen_shifts"."settlement_status" in ('None','Pending','Approved','Rejected') and (("canteen_shifts"."settlement_status" = 'None') = ("canteen_shifts"."settlement_ref" is null)) and ("canteen_shifts"."settlement_status" = 'None' or "canteen_shifts"."closed_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "canteen_refunds" ADD COLUMN "shift_id" text;--> statement-breakpoint
ALTER TABLE "canteen_sales" ADD COLUMN "shift_id" text;--> statement-breakpoint
ALTER TABLE "canteen_wallet_entries" ADD COLUMN "shift_id" text;--> statement-breakpoint
ALTER TABLE "canteen_shifts" ADD CONSTRAINT "canteen_shifts_cashier_id_employees_employee_id_fk" FOREIGN KEY ("cashier_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_shifts" ADD CONSTRAINT "canteen_shifts_settlement_ref_money_entries_id_fk" FOREIGN KEY ("settlement_ref") REFERENCES "public"."money_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "canteen_shifts_one_open_uq" ON "canteen_shifts" USING btree ("cashier_id") WHERE "canteen_shifts"."closed_at" is null;--> statement-breakpoint
CREATE INDEX "canteen_shifts_settlement_ref_idx" ON "canteen_shifts" USING btree ("settlement_ref");--> statement-breakpoint
ALTER TABLE "canteen_refunds" ADD CONSTRAINT "canteen_refunds_shift_id_canteen_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."canteen_shifts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_sales" ADD CONSTRAINT "canteen_sales_shift_id_canteen_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."canteen_shifts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_wallet_entries" ADD CONSTRAINT "canteen_wallet_entries_shift_id_canteen_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."canteen_shifts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER "canteen_shifts_set_updated_at" BEFORE UPDATE ON "canteen_shifts" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();--> statement-breakpoint
-- A shift is never deleted. Who opened it and with how much never changes, and once closed its
-- cash figures are final; only the settlement columns move afterwards.
CREATE TRIGGER "canteen_shifts_no_delete" BEFORE DELETE ON "canteen_shifts" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();--> statement-breakpoint
CREATE TRIGGER "canteen_shifts_no_truncate" BEFORE TRUNCATE ON "canteen_shifts" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();--> statement-breakpoint
CREATE TRIGGER "canteen_shifts_fixed_opening" BEFORE UPDATE ON "canteen_shifts" FOR EACH ROW
WHEN (ROW(NEW."cashier_id", NEW."opening", NEW."opened_at") IS DISTINCT FROM ROW(OLD."cashier_id", OLD."opening", OLD."opened_at"))
EXECUTE FUNCTION rooh_refuse_change();--> statement-breakpoint
CREATE TRIGGER "canteen_shifts_closed_final" BEFORE UPDATE ON "canteen_shifts" FOR EACH ROW
WHEN (OLD."closed_at" IS NOT NULL AND ROW(NEW."closed_at", NEW."counted", NEW."expected", NEW."difference", NEW."note") IS DISTINCT FROM ROW(OLD."closed_at", OLD."counted", OLD."expected", OLD."difference", OLD."note"))
EXECUTE FUNCTION rooh_refuse_change();
