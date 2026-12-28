CREATE TABLE "finance_settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"approval_limit" numeric(14, 2) NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_settings_singleton_ck" CHECK ("finance_settings"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "finance_settings" ADD CONSTRAINT "finance_settings_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;