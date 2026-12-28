CREATE TABLE "bills" (
	"id" text PRIMARY KEY NOT NULL,
	"po_no" text DEFAULT '' NOT NULL,
	"supplier" text NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"bill_no" text NOT NULL,
	"day" date NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"head" text DEFAULT '' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"file_name" text,
	"file_size" integer,
	"file_type" text,
	"status" text DEFAULT 'Unpaid' NOT NULL,
	"paid_from" text,
	"paid_on" date,
	"by_id" text NOT NULL,
	"paid_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bills_status_ck" CHECK ("bills"."status" in ('Unpaid','Paid')),
	CONSTRAINT "bills_amount_ck" CHECK ("bills"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "petty_advances" (
	"id" text PRIMARY KEY NOT NULL,
	"emp_id" text NOT NULL,
	"day" date NOT NULL,
	"assigned" numeric(14, 2) NOT NULL,
	"status" text DEFAULT 'Open' NOT NULL,
	"settled_on" date,
	"by_id" text NOT NULL,
	"settled_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "petty_advances_status_ck" CHECK ("petty_advances"."status" in ('Open','Settled')),
	CONSTRAINT "petty_advances_assigned_ck" CHECK ("petty_advances"."assigned" > 0)
);
--> statement-breakpoint
CREATE TABLE "petty_lines" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"advance_id" text NOT NULL,
	"day" date NOT NULL,
	"description" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "petty_lines_amount_ck" CHECK ("petty_lines"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_paid_by_employees_employee_id_fk" FOREIGN KEY ("paid_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "petty_advances" ADD CONSTRAINT "petty_advances_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "petty_advances" ADD CONSTRAINT "petty_advances_settled_by_employees_employee_id_fk" FOREIGN KEY ("settled_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "petty_lines" ADD CONSTRAINT "petty_lines_advance_id_petty_advances_id_fk" FOREIGN KEY ("advance_id") REFERENCES "public"."petty_advances"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "petty_lines" ADD CONSTRAINT "petty_lines_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bills_supplier_bill_uq" ON "bills" USING btree (lower("supplier"),lower("bill_no"));