CREATE TABLE "pay_runs" (
	"month" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'Draft' NOT NULL,
	"rows" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"submitted_by" text,
	"submitted_on" date,
	"approved_by" text,
	"approved_on" date,
	"returns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pay_runs_month_ck" CHECK ("pay_runs"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "pay_runs_status_ck" CHECK ("pay_runs"."status" in ('Draft','Waiting','Approved')),
	CONSTRAINT "pay_runs_maker_checker_ck" CHECK ("pay_runs"."status" <> 'Approved' or ("pay_runs"."approved_by" is not null and "pay_runs"."approved_by" <> "pay_runs"."submitted_by"))
);
--> statement-breakpoint
ALTER TABLE "pay_runs" ADD CONSTRAINT "pay_runs_submitted_by_employees_employee_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_runs" ADD CONSTRAINT "pay_runs_approved_by_employees_employee_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER "pay_runs_set_updated_at" BEFORE UPDATE ON "pay_runs" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
