CREATE TABLE "karz_approvals" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"loan_id" text NOT NULL,
	"step" text NOT NULL,
	"decision" text NOT NULL,
	"by_id" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "karz_approvals_step_ck" CHECK ("karz_approvals"."step" in ('HR','Manager','Super Admin')),
	CONSTRAINT "karz_approvals_decision_ck" CHECK ("karz_approvals"."decision" in ('Approved','Rejected'))
);
--> statement-breakpoint
CREATE TABLE "karz_loans" (
	"id" text PRIMARY KEY NOT NULL,
	"emp_id" text NOT NULL,
	"designation" text DEFAULT '' NOT NULL,
	"day" date NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"months" integer NOT NULL,
	"monthly" numeric(14, 2) NOT NULL,
	"session" text DEFAULT '' NOT NULL,
	"requested_by" text NOT NULL,
	"disbursed_on" date,
	"disbursed_from" text,
	"disbursed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "karz_loans_amount_ck" CHECK ("karz_loans"."amount" > 0 and "karz_loans"."amount" <= 500000),
	CONSTRAINT "karz_loans_months_ck" CHECK ("karz_loans"."months" between 1 and 36)
);
--> statement-breakpoint
CREATE TABLE "karz_repayments" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"loan_id" text NOT NULL,
	"day" date NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"by_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "karz_repayments_amount_ck" CHECK ("karz_repayments"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "karz_approvals" ADD CONSTRAINT "karz_approvals_loan_id_karz_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."karz_loans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "karz_approvals" ADD CONSTRAINT "karz_approvals_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "karz_loans" ADD CONSTRAINT "karz_loans_requested_by_employees_employee_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "karz_loans" ADD CONSTRAINT "karz_loans_disbursed_by_employees_employee_id_fk" FOREIGN KEY ("disbursed_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "karz_repayments" ADD CONSTRAINT "karz_repayments_loan_id_karz_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."karz_loans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "karz_repayments" ADD CONSTRAINT "karz_repayments_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "karz_approvals_loan_step_uq" ON "karz_approvals" USING btree ("loan_id","step");