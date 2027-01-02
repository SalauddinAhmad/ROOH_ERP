CREATE TABLE "eca_clubs" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eca_members" (
	"club_id" text NOT NULL,
	"student_id" text NOT NULL,
	"session" text NOT NULL,
	"since" date NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "eca_members_club_id_student_id_session_pk" PRIMARY KEY("club_id","student_id","session")
);
--> statement-breakpoint
CREATE TABLE "library_issues" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"person_id" text NOT NULL,
	"item_id" text NOT NULL,
	"qty" integer NOT NULL,
	"issue_date" date NOT NULL,
	"due_date" date NOT NULL,
	"returned_on" date,
	"fine" numeric(12, 2) DEFAULT '0' NOT NULL,
	"rule_fine" numeric(12, 2) DEFAULT '0' NOT NULL,
	"issued_by" text NOT NULL,
	"returned_by" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_issues_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "library_issues_kind_ck" CHECK ("library_issues"."kind" in ('Student','Teacher')),
	CONSTRAINT "library_issues_qty_ck" CHECK ("library_issues"."qty" > 0),
	CONSTRAINT "library_issues_due_ck" CHECK ("library_issues"."due_date" >= "library_issues"."issue_date"),
	CONSTRAINT "library_issues_fine_ck" CHECK ("library_issues"."fine" >= 0 and "library_issues"."rule_fine" >= 0)
);
--> statement-breakpoint
CREATE TABLE "library_items" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"qty" integer NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_items_qty_ck" CHECK ("library_items"."qty" >= 0),
	CONSTRAINT "library_items_price_ck" CHECK ("library_items"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "library_receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"item_name" text NOT NULL,
	"category" text NOT NULL,
	"campus" text NOT NULL,
	"qty" integer NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"receipt_date" date NOT NULL,
	"created_by" text,
	"approved_by" text,
	"approved_at" timestamp with time zone,
	"item_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_receipts_qty_ck" CHECK ("library_receipts"."qty" > 0),
	CONSTRAINT "library_receipts_price_ck" CHECK ("library_receipts"."price" >= 0),
	CONSTRAINT "library_receipts_status_ck" CHECK ("library_receipts"."status" in ('Pending','Approved')),
	CONSTRAINT "library_receipts_maker_checker_ck" CHECK ("library_receipts"."approved_by" is null or "library_receipts"."created_by" is null or "library_receipts"."approved_by" <> "library_receipts"."created_by")
);
--> statement-breakpoint
CREATE TABLE "library_sales" (
	"id" text PRIMARY KEY NOT NULL,
	"item_id" text NOT NULL,
	"buyer_id" text NOT NULL,
	"qty" integer NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"sale_date" date NOT NULL,
	"sold_by" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_sales_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "library_sales_qty_ck" CHECK ("library_sales"."qty" > 0)
);
--> statement-breakpoint
CREATE TABLE "spr_daily_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"halaqa_id" text NOT NULL,
	"log_date" date NOT NULL,
	"term" text NOT NULL,
	"rows" jsonb NOT NULL,
	"saved_by" text NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spr_daily_logs_rows_ck" CHECK (jsonb_typeof("spr_daily_logs"."rows") = 'object')
);
--> statement-breakpoint
CREATE TABLE "spr_halaqa_members" (
	"halaqa_id" text NOT NULL,
	"program" text NOT NULL,
	"student_id" text NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spr_halaqa_members_halaqa_id_student_id_pk" PRIMARY KEY("halaqa_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "spr_halaqas" (
	"id" text PRIMARY KEY NOT NULL,
	"program" text NOT NULL,
	"halaqa_number" text NOT NULL,
	"room" text NOT NULL,
	"start_date" date NOT NULL,
	"ostad_id" text NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spr_halaqas_program_ck" CHECK ("spr_halaqas"."program" in ('Hifz','Arabic'))
);
--> statement-breakpoint
CREATE TABLE "spr_targets" (
	"halaqa_id" text NOT NULL,
	"period" text NOT NULL,
	"student_id" text NOT NULL,
	"target" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spr_targets_halaqa_id_period_student_id_pk" PRIMARY KEY("halaqa_id","period","student_id")
);
--> statement-breakpoint
ALTER TABLE "eca_members" ADD CONSTRAINT "eca_members_club_id_eca_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."eca_clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eca_members" ADD CONSTRAINT "eca_members_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_issues" ADD CONSTRAINT "library_issues_item_id_library_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."library_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_issues" ADD CONSTRAINT "library_issues_issued_by_employees_employee_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_issues" ADD CONSTRAINT "library_issues_returned_by_employees_employee_id_fk" FOREIGN KEY ("returned_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_receipts" ADD CONSTRAINT "library_receipts_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_receipts" ADD CONSTRAINT "library_receipts_approved_by_employees_employee_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_receipts" ADD CONSTRAINT "library_receipts_item_id_library_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."library_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_sales" ADD CONSTRAINT "library_sales_item_id_library_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."library_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_sales" ADD CONSTRAINT "library_sales_buyer_id_students_student_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_sales" ADD CONSTRAINT "library_sales_sold_by_employees_employee_id_fk" FOREIGN KEY ("sold_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spr_daily_logs" ADD CONSTRAINT "spr_daily_logs_halaqa_id_spr_halaqas_id_fk" FOREIGN KEY ("halaqa_id") REFERENCES "public"."spr_halaqas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spr_daily_logs" ADD CONSTRAINT "spr_daily_logs_saved_by_employees_employee_id_fk" FOREIGN KEY ("saved_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spr_halaqa_members" ADD CONSTRAINT "spr_halaqa_members_halaqa_id_spr_halaqas_id_fk" FOREIGN KEY ("halaqa_id") REFERENCES "public"."spr_halaqas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spr_halaqa_members" ADD CONSTRAINT "spr_halaqa_members_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spr_halaqas" ADD CONSTRAINT "spr_halaqas_ostad_id_employees_employee_id_fk" FOREIGN KEY ("ostad_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spr_targets" ADD CONSTRAINT "spr_targets_halaqa_id_spr_halaqas_id_fk" FOREIGN KEY ("halaqa_id") REFERENCES "public"."spr_halaqas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spr_targets" ADD CONSTRAINT "spr_targets_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "eca_clubs_name_uq" ON "eca_clubs" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "eca_members_student_idx" ON "eca_members" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "library_issues_item_idx" ON "library_issues" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "library_issues_person_idx" ON "library_issues" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "library_sales_buyer_idx" ON "library_sales" USING btree ("buyer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "spr_daily_logs_day_uq" ON "spr_daily_logs" USING btree ("halaqa_id","log_date") WHERE "spr_daily_logs"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "spr_halaqa_members_one_uq" ON "spr_halaqa_members" USING btree ("program","student_id") WHERE "spr_halaqa_members"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "spr_halaqas_number_uq" ON "spr_halaqas" USING btree ("program",lower("halaqa_number")) WHERE "spr_halaqas"."archived_at" is null;--> statement-breakpoint
CREATE INDEX "spr_targets_student_idx" ON "spr_targets" USING btree ("student_id");