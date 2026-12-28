CREATE TABLE "fee_charges" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"month" text NOT NULL,
	"type_name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"due_date" date NOT NULL,
	"kind" text NOT NULL,
	"created_on" date NOT NULL,
	"status" text DEFAULT 'Active' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_charges_amount_ck" CHECK ("fee_charges"."amount" > 0),
	CONSTRAINT "fee_charges_kind_ck" CHECK ("fee_charges"."kind" in ('Regular','Dues','Extra')),
	CONSTRAINT "fee_charges_status_ck" CHECK ("fee_charges"."status" in ('Active','Removed'))
);
--> statement-breakpoint
CREATE TABLE "fee_concessions" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"discount_type" text NOT NULL,
	"applicable_for" text NOT NULL,
	"mode" text NOT NULL,
	"value" numeric(12, 2) NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"created_on" date NOT NULL,
	"decided_on" date,
	"recommended_by" text,
	"decided_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_concessions_mode_ck" CHECK ("fee_concessions"."mode" in ('%','Fixed')),
	CONSTRAINT "fee_concessions_value_ck" CHECK ("fee_concessions"."value" > 0),
	CONSTRAINT "fee_concessions_status_ck" CHECK ("fee_concessions"."status" in ('Pending','Approved','Rejected'))
);
--> statement-breakpoint
CREATE TABLE "fee_receipt_lines" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"payment_id" text NOT NULL,
	"invoice_id" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	CONSTRAINT "fee_receipt_lines_amount_ck" CHECK ("fee_receipt_lines"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "fee_receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"receipt_no" text NOT NULL,
	"student_id" text NOT NULL,
	"day" date NOT NULL,
	"mode" text NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"total" numeric(12, 2) NOT NULL,
	"collected_by" text NOT NULL,
	"collected_by_name" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_receipts_receipt_no_unique" UNIQUE("receipt_no"),
	CONSTRAINT "fee_receipts_total_ck" CHECK ("fee_receipts"."total" > 0),
	CONSTRAINT "fee_receipts_mode_ck" CHECK ("fee_receipts"."mode" in ('Cash','Bank','bKash','Nagad','Other')),
	CONSTRAINT "fee_receipts_status_ck" CHECK ("fee_receipts"."status" in ('Pending','Approved','Rejected'))
);
--> statement-breakpoint
ALTER TABLE "fee_charges" ADD CONSTRAINT "fee_charges_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_recommended_by_employees_employee_id_fk" FOREIGN KEY ("recommended_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD CONSTRAINT "fee_concessions_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_receipt_lines" ADD CONSTRAINT "fee_receipt_lines_payment_id_fee_receipts_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."fee_receipts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_receipt_lines" ADD CONSTRAINT "fee_receipt_lines_invoice_id_fee_charges_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."fee_charges"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_collected_by_employees_employee_id_fk" FOREIGN KEY ("collected_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fee_charges_active_uq" ON "fee_charges" USING btree ("student_id","month","type_name") WHERE "fee_charges"."status" = 'Active';--> statement-breakpoint
CREATE INDEX "fee_charges_student_idx" ON "fee_charges" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "fee_concessions_student_idx" ON "fee_concessions" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fee_receipt_lines_uq" ON "fee_receipt_lines" USING btree ("payment_id","invoice_id");--> statement-breakpoint
CREATE INDEX "fee_receipt_lines_invoice_idx" ON "fee_receipt_lines" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "fee_receipts_student_idx" ON "fee_receipts" USING btree ("student_id");