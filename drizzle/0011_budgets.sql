CREATE TABLE "budgets" (
	"id" text PRIMARY KEY NOT NULL,
	"program" text NOT NULL,
	"guests" integer DEFAULT 0 NOT NULL,
	"campus" text DEFAULT '' NOT NULL,
	"day" date NOT NULL,
	"lines" jsonb NOT NULL,
	"status" text DEFAULT 'Draft' NOT NULL,
	"by_id" text NOT NULL,
	"decided_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budgets_status_ck" CHECK ("budgets"."status" in ('Draft','Submitted','Approved','Rejected')),
	CONSTRAINT "budgets_guests_ck" CHECK ("budgets"."guests" >= 0)
);
--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;