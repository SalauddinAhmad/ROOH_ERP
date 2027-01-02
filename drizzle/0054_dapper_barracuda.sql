CREATE TABLE "hr_list_items" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"type" text,
	"removed_at" timestamp with time zone,
	"removed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_list_items_kind_ck" CHECK ("hr_list_items"."kind" in ('titles','designations','departments')),
	CONSTRAINT "hr_list_items_type_ck" CHECK (("hr_list_items"."kind" = 'departments') = ("hr_list_items"."type" is not null))
);
--> statement-breakpoint
CREATE TABLE "payroll_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"exempt_pct" numeric(5, 2) NOT NULL,
	"male_threshold" numeric(14, 2) NOT NULL,
	"female_threshold" numeric(14, 2) NOT NULL,
	"rate_pct" numeric(5, 2) NOT NULL,
	"ot_rate" numeric(12, 2) NOT NULL,
	"late_rule" integer NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payroll_settings_one_row_ck" CHECK ("payroll_settings"."id" = 'current'),
	CONSTRAINT "payroll_settings_late_rule_ck" CHECK ("payroll_settings"."late_rule" between 1 and 10)
);
--> statement-breakpoint
ALTER TABLE "leave_requests" DROP CONSTRAINT "leave_requests_status_ck";--> statement-breakpoint
ALTER TABLE "leave_requests" DROP CONSTRAINT "leave_requests_maker_checker_ck";--> statement-breakpoint
ALTER TABLE "resignations" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "resignations" ADD COLUMN "settlement" jsonb;--> statement-breakpoint
ALTER TABLE "salary_changes" ADD COLUMN "arrears" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "salary_changes" ADD COLUMN "arrears_paid_in" text;--> statement-breakpoint
ALTER TABLE "salary_changes" ADD COLUMN "arrears_settled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_checkins" ADD COLUMN "manual_in" text;--> statement-breakpoint
ALTER TABLE "staff_checkins" ADD COLUMN "manual_out" text;--> statement-breakpoint
ALTER TABLE "staff_checkins" ADD COLUMN "corrected_by" text;--> statement-breakpoint
ALTER TABLE "staff_letters" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "staff_letters" ADD COLUMN "removed_by" text;--> statement-breakpoint
ALTER TABLE "hr_list_items" ADD CONSTRAINT "hr_list_items_removed_by_employees_employee_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_settings" ADD CONSTRAINT "payroll_settings_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hr_list_items_live_uq" ON "hr_list_items" USING btree ("kind",lower("name")) WHERE "hr_list_items"."removed_at" is null;--> statement-breakpoint
ALTER TABLE "resignations" ADD CONSTRAINT "resignations_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_checkins" ADD CONSTRAINT "staff_checkins_corrected_by_employees_employee_id_fk" FOREIGN KEY ("corrected_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_letters" ADD CONSTRAINT "staff_letters_removed_by_employees_employee_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "resignations_one_pending_uq" ON "resignations" USING btree ("employee_id") WHERE "resignations"."status" = 'Pending';--> statement-breakpoint
CREATE UNIQUE INDEX "salary_changes_one_pending_uq" ON "salary_changes" USING btree ("employee_id") WHERE "salary_changes"."status" = 'Pending';--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_status_ck" CHECK ("leave_requests"."status" in ('Pending','Approved','Rejected','Cancelled'));--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_maker_checker_ck" CHECK ("leave_requests"."status" in ('Pending','Cancelled') or ("leave_requests"."decided_by" is not null and "leave_requests"."decided_by" <> "leave_requests"."employee_id"));--> statement-breakpoint
ALTER TABLE "staff_checkins" ADD CONSTRAINT "staff_checkins_manual_ck" CHECK (("staff_checkins"."manual_in" is null or "staff_checkins"."manual_in" ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$') and ("staff_checkins"."manual_out" is null or "staff_checkins"."manual_out" ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'));