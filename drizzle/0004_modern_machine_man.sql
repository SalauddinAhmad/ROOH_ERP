CREATE TABLE "money_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"day" date NOT NULL,
	"account" text NOT NULL,
	"head" text NOT NULL,
	"student_id" text,
	"description" text DEFAULT '' NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"by_id" text NOT NULL,
	"checked_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "money_entries_kind_ck" CHECK ("money_entries"."kind" in ('income','expense')),
	CONSTRAINT "money_entries_status_ck" CHECK ("money_entries"."status" in ('Pending','Approved','Rejected')),
	CONSTRAINT "money_entries_account_ck" CHECK ("money_entries"."account" in ('Cash','Bank','Other')),
	CONSTRAINT "money_entries_amount_ck" CHECK ("money_entries"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "transfer_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"day" date NOT NULL,
	"from_account" text NOT NULL,
	"to_account" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfer_entries_distinct_ck" CHECK ("transfer_entries"."from_account" <> "transfer_entries"."to_account"),
	CONSTRAINT "transfer_entries_amount_ck" CHECK ("transfer_entries"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_checked_by_employees_employee_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_entries" ADD CONSTRAINT "transfer_entries_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "money_entries_day_idx" ON "money_entries" USING btree ("day");