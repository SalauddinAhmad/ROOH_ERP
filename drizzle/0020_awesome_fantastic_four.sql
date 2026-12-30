CREATE TABLE "cert_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"sign1" text NOT NULL,
	"sign2" text NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "school_houses" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sold_forms" (
	"form_no" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"sold_date" date NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"payment_mode" text NOT NULL,
	"record" jsonb NOT NULL,
	"sold_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sold_forms_price_ck" CHECK ("sold_forms"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "student_exits" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"exit_date" date NOT NULL,
	"reason" text NOT NULL,
	"feedback" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"requested_by" text NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_exits_status_ck" CHECK ("student_exits"."status" in ('Pending','Approved','Rejected'))
);
--> statement-breakpoint
CREATE TABLE "student_incidents" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"incident_date" date NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"action" text DEFAULT '' NOT NULL,
	"file" jsonb,
	"recorded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tc_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"requested_on" date NOT NULL,
	"cert_no" text,
	"issued_on" date,
	"requested_by" text NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tc_requests_status_ck" CHECK ("tc_requests"."status" in ('Pending','Approved','Rejected'))
);
--> statement-breakpoint
ALTER TABLE "cert_settings" ADD CONSTRAINT "cert_settings_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sold_forms" ADD CONSTRAINT "sold_forms_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sold_forms" ADD CONSTRAINT "sold_forms_sold_by_employees_employee_id_fk" FOREIGN KEY ("sold_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_exits" ADD CONSTRAINT "student_exits_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_exits" ADD CONSTRAINT "student_exits_requested_by_employees_employee_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_exits" ADD CONSTRAINT "student_exits_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_incidents" ADD CONSTRAINT "student_incidents_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_incidents" ADD CONSTRAINT "student_incidents_recorded_by_employees_employee_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tc_requests" ADD CONSTRAINT "tc_requests_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tc_requests" ADD CONSTRAINT "tc_requests_requested_by_employees_employee_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tc_requests" ADD CONSTRAINT "tc_requests_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "school_houses_name_uq" ON "school_houses" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "sold_forms_formno_ci_uq" ON "sold_forms" USING btree (lower("form_no"));--> statement-breakpoint
CREATE UNIQUE INDEX "student_exits_one_pending" ON "student_exits" USING btree ("student_id") WHERE "student_exits"."status" = 'Pending';--> statement-breakpoint
CREATE INDEX "student_incidents_student_idx" ON "student_incidents" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tc_requests_cert_no_uq" ON "tc_requests" USING btree ("cert_no");--> statement-breakpoint
CREATE UNIQUE INDEX "tc_requests_one_pending" ON "tc_requests" USING btree ("student_id") WHERE "tc_requests"."status" = 'Pending';