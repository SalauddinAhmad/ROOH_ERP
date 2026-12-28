CREATE TABLE "reconciliations" (
	"id" text PRIMARY KEY NOT NULL,
	"account" text NOT NULL,
	"day" date NOT NULL,
	"statement" numeric(14, 2) NOT NULL,
	"adjustment" numeric(14, 2) NOT NULL,
	"book" numeric(14, 2) NOT NULL,
	"difference" numeric(14, 2) NOT NULL,
	"note" text NOT NULL,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reconciliations_account_ck" CHECK ("reconciliations"."account" in ('Cash','Bank','Other'))
);
--> statement-breakpoint
ALTER TABLE "reconciliations" ADD CONSTRAINT "reconciliations_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reconciliations_account_day_uq" ON "reconciliations" USING btree ("account","day");