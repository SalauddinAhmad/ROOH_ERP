CREATE TABLE "exit_interviews" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_id" text NOT NULL,
	"day" date NOT NULL,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"strongest" text DEFAULT '' NOT NULL,
	"improve" text DEFAULT '' NOT NULL,
	"supervisor" text DEFAULT '' NOT NULL,
	"rating" integer NOT NULL,
	"recorded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exit_interviews_rating_ck" CHECK ("exit_interviews"."rating" between 1 and 5),
	CONSTRAINT "exit_interviews_reasons_ck" CHECK (jsonb_typeof("exit_interviews"."reasons") = 'array')
);
--> statement-breakpoint
CREATE TABLE "leave_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_id" text NOT NULL,
	"type" text NOT NULL,
	"from_day" date NOT NULL,
	"to_day" date NOT NULL,
	"days" integer NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"applied_on" date NOT NULL,
	"decided_by" text,
	"decided_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leave_requests_days_ck" CHECK ("leave_requests"."days" >= 1 and "leave_requests"."to_day" >= "leave_requests"."from_day"),
	CONSTRAINT "leave_requests_status_ck" CHECK ("leave_requests"."status" in ('Pending','Approved','Rejected')),
	CONSTRAINT "leave_requests_maker_checker_ck" CHECK ("leave_requests"."status" = 'Pending' or ("leave_requests"."decided_by" is not null and "leave_requests"."decided_by" <> "leave_requests"."employee_id"))
);
--> statement-breakpoint
CREATE TABLE "pay_profiles" (
	"employee_id" text PRIMARY KEY NOT NULL,
	"gross" numeric(12, 2) DEFAULT '0' NOT NULL,
	"basic_pct" integer DEFAULT 60 NOT NULL,
	"allowance" numeric(12, 2) DEFAULT '0' NOT NULL,
	"lunch" numeric(12, 2) DEFAULT '0' NOT NULL,
	"loan" numeric(12, 2) DEFAULT '0' NOT NULL,
	"other_deduction" numeric(12, 2) DEFAULT '0' NOT NULL,
	"pay_type" text DEFAULT 'Bank Account' NOT NULL,
	"bank_name" text DEFAULT '' NOT NULL,
	"account_name" text DEFAULT '' NOT NULL,
	"account_no" text DEFAULT '' NOT NULL,
	"branch" text DEFAULT '' NOT NULL,
	"gender" text DEFAULT 'Male' NOT NULL,
	"file_no" text DEFAULT '' NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pay_profiles_basic_ck" CHECK ("pay_profiles"."basic_pct" between 0 and 100),
	CONSTRAINT "pay_profiles_gross_ck" CHECK ("pay_profiles"."gross" >= 0),
	CONSTRAINT "pay_profiles_money_ck" CHECK ("pay_profiles"."allowance" >= 0 and "pay_profiles"."lunch" >= 0 and "pay_profiles"."loan" >= 0 and "pay_profiles"."other_deduction" >= 0),
	CONSTRAINT "pay_profiles_pay_type_ck" CHECK ("pay_profiles"."pay_type" in ('Bank Account','Cash')),
	CONSTRAINT "pay_profiles_gender_ck" CHECK ("pay_profiles"."gender" in ('Male','Female'))
);
--> statement-breakpoint
CREATE TABLE "payroll_month_inputs" (
	"employee_id" text NOT NULL,
	"month" text NOT NULL,
	"overtime_hours" numeric(6, 2) DEFAULT '0' NOT NULL,
	"festival" numeric(12, 2) DEFAULT '0' NOT NULL,
	"adjustment_add" numeric(12, 2) DEFAULT '0' NOT NULL,
	"adjustment_deduct" numeric(12, 2) DEFAULT '0' NOT NULL,
	"adjustment_note" text DEFAULT '' NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payroll_month_inputs_employee_id_month_pk" PRIMARY KEY("employee_id","month"),
	CONSTRAINT "payroll_month_inputs_month_ck" CHECK ("payroll_month_inputs"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "payroll_month_inputs_amounts_ck" CHECK ("payroll_month_inputs"."overtime_hours" >= 0 and "payroll_month_inputs"."festival" >= 0 and "payroll_month_inputs"."adjustment_add" >= 0 and "payroll_month_inputs"."adjustment_deduct" >= 0)
);
--> statement-breakpoint
CREATE TABLE "resignations" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_id" text NOT NULL,
	"last_day" date NOT NULL,
	"created_on" date NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"approver_id" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"decided_by" text,
	"clearance" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resignations_status_ck" CHECK ("resignations"."status" in ('Pending','Approved','Rejected')),
	CONSTRAINT "resignations_maker_checker_ck" CHECK ("resignations"."status" = 'Pending' or ("resignations"."decided_by" is not null and "resignations"."decided_by" <> "resignations"."employee_id"))
);
--> statement-breakpoint
CREATE TABLE "salary_changes" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_id" text NOT NULL,
	"previous" numeric(12, 2) NOT NULL,
	"increment" numeric(12, 2) NOT NULL,
	"next" numeric(12, 2) NOT NULL,
	"month" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"created_by" text NOT NULL,
	"decided_by" text,
	"decided_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salary_changes_month_ck" CHECK ("salary_changes"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "salary_changes_status_ck" CHECK ("salary_changes"."status" in ('Pending','Approved','Rejected')),
	CONSTRAINT "salary_changes_next_ck" CHECK ("salary_changes"."next" >= 0 and "salary_changes"."next" = "salary_changes"."previous" + "salary_changes"."increment"),
	CONSTRAINT "salary_changes_maker_checker_ck" CHECK ("salary_changes"."status" = 'Pending' or ("salary_changes"."decided_by" is not null and "salary_changes"."decided_by" <> "salary_changes"."created_by"))
);
--> statement-breakpoint
CREATE TABLE "staff_checkins" (
	"employee_id" text NOT NULL,
	"day" date NOT NULL,
	"in_time" text,
	"out_time" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_checkins_employee_id_day_pk" PRIMARY KEY("employee_id","day"),
	CONSTRAINT "staff_checkins_time_ck" CHECK (("staff_checkins"."in_time" is null or "staff_checkins"."in_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') and ("staff_checkins"."out_time" is null or "staff_checkins"."out_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
);
--> statement-breakpoint
CREATE TABLE "staff_letters" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_id" text NOT NULL,
	"kind" text NOT NULL,
	"day" date NOT NULL,
	"start_day" date,
	"body" text DEFAULT '' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "exit_interviews" ADD CONSTRAINT "exit_interviews_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exit_interviews" ADD CONSTRAINT "exit_interviews_recorded_by_employees_employee_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_profiles" ADD CONSTRAINT "pay_profiles_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_profiles" ADD CONSTRAINT "pay_profiles_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_month_inputs" ADD CONSTRAINT "payroll_month_inputs_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_month_inputs" ADD CONSTRAINT "payroll_month_inputs_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resignations" ADD CONSTRAINT "resignations_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resignations" ADD CONSTRAINT "resignations_approver_id_employees_employee_id_fk" FOREIGN KEY ("approver_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resignations" ADD CONSTRAINT "resignations_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_changes" ADD CONSTRAINT "salary_changes_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_changes" ADD CONSTRAINT "salary_changes_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_changes" ADD CONSTRAINT "salary_changes_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_checkins" ADD CONSTRAINT "staff_checkins_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_letters" ADD CONSTRAINT "staff_letters_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_letters" ADD CONSTRAINT "staff_letters_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leave_requests_employee_idx" ON "leave_requests" USING btree ("employee_id","from_day");--> statement-breakpoint
CREATE INDEX "salary_changes_employee_idx" ON "salary_changes" USING btree ("employee_id","status");--> statement-breakpoint
CREATE INDEX "staff_letters_employee_idx" ON "staff_letters" USING btree ("employee_id","day");
--> statement-breakpoint
CREATE TRIGGER "exit_interviews_set_updated_at" BEFORE UPDATE ON "exit_interviews" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "leave_requests_set_updated_at" BEFORE UPDATE ON "leave_requests" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "pay_profiles_set_updated_at" BEFORE UPDATE ON "pay_profiles" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "payroll_month_inputs_set_updated_at" BEFORE UPDATE ON "payroll_month_inputs" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "resignations_set_updated_at" BEFORE UPDATE ON "resignations" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "salary_changes_set_updated_at" BEFORE UPDATE ON "salary_changes" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "staff_checkins_set_updated_at" BEFORE UPDATE ON "staff_checkins" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "staff_letters_set_updated_at" BEFORE UPDATE ON "staff_letters" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
