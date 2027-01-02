CREATE TABLE "academic_class_staff" (
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"teacher_id" text,
	"coordinator_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_class_staff_class_name_section_pk" PRIMARY KEY("class_name","section")
);
--> statement-breakpoint
CREATE TABLE "academic_periods" (
	"period_no" integer PRIMARY KEY NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_periods_no_ck" CHECK ("academic_periods"."period_no" > 0)
);
--> statement-breakpoint
CREATE TABLE "academic_routine" (
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"day" text NOT NULL,
	"period_no" integer NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"teacher_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_routine_class_name_section_day_period_no_pk" PRIMARY KEY("class_name","section","day","period_no"),
	CONSTRAINT "academic_routine_day_ck" CHECK ("academic_routine"."day" in ('Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'))
);
--> statement-breakpoint
CREATE TABLE "academic_sections" (
	"id" text PRIMARY KEY NOT NULL,
	"session" text NOT NULL,
	"campus" text NOT NULL,
	"school_type" text NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"class_order" integer NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"approved_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_sections_order_ck" CHECK ("academic_sections"."class_order" between 1 and 30),
	CONSTRAINT "academic_sections_maker_checker_ck" CHECK ("academic_sections"."approved_by" is null or "academic_sections"."created_by" is null or "academic_sections"."approved_by" <> "academic_sections"."created_by")
);
--> statement-breakpoint
CREATE TABLE "academic_subjects" (
	"id" text PRIMARY KEY NOT NULL,
	"session" text NOT NULL,
	"class_name" text NOT NULL,
	"name" text NOT NULL,
	"exam_eligible" boolean NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"approved_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_subjects_maker_checker_ck" CHECK ("academic_subjects"."approved_by" is null or "academic_subjects"."created_by" is null or "academic_subjects"."approved_by" <> "academic_subjects"."created_by")
);
--> statement-breakpoint
ALTER TABLE "academic_class_staff" ADD CONSTRAINT "academic_class_staff_teacher_id_employees_employee_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_class_staff" ADD CONSTRAINT "academic_class_staff_coordinator_id_employees_employee_id_fk" FOREIGN KEY ("coordinator_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_routine" ADD CONSTRAINT "academic_routine_period_no_academic_periods_period_no_fk" FOREIGN KEY ("period_no") REFERENCES "public"."academic_periods"("period_no") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_routine" ADD CONSTRAINT "academic_routine_teacher_id_employees_employee_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_sections" ADD CONSTRAINT "academic_sections_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_sections" ADD CONSTRAINT "academic_sections_approved_by_employees_employee_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_subjects" ADD CONSTRAINT "academic_subjects_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_subjects" ADD CONSTRAINT "academic_subjects_approved_by_employees_employee_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_class_staff_teacher_uq" ON "academic_class_staff" USING btree ("teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_routine_teacher_uq" ON "academic_routine" USING btree ("day","period_no","teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "academic_sections_uq" ON "academic_sections" USING btree ("session","class_name",lower("section")) WHERE "academic_sections"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_subjects_uq" ON "academic_subjects" USING btree ("class_name","session",lower("name")) WHERE "academic_subjects"."archived_at" is null;