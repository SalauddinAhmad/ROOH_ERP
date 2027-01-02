CREATE TABLE "library_settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"fine_per_day" integer DEFAULT 10 NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_settings_singleton_ck" CHECK ("library_settings"."id" = 1),
	CONSTRAINT "library_settings_fine_ck" CHECK ("library_settings"."fine_per_day" between 0 and 1000)
);
--> statement-breakpoint
ALTER TABLE "library_items" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "library_settings" ADD CONSTRAINT "library_settings_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_idempotency_key_unique" UNIQUE("idempotency_key");