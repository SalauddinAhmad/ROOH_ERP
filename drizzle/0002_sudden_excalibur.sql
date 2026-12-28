CREATE TABLE "closed_periods" (
	"month" text PRIMARY KEY NOT NULL,
	"closed_by" text NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "closed_periods_month_ck" CHECK ("closed_periods"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "closed_periods" ADD CONSTRAINT "closed_periods_closed_by_employees_employee_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;