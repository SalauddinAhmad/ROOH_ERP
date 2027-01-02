CREATE TABLE "academic_extra_classes" (
	"id" text PRIMARY KEY NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"subject" text NOT NULL,
	"class_date" date NOT NULL,
	"class_time" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"students" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"added_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_extra_classes_students_ck" CHECK (jsonb_typeof("academic_extra_classes"."students") = 'array')
);
--> statement-breakpoint
CREATE TABLE "academic_meetings" (
	"id" text PRIMARY KEY NOT NULL,
	"department" text NOT NULL,
	"title" text NOT NULL,
	"meeting_date" date NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"added_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_meetings_items_ck" CHECK (jsonb_typeof("academic_meetings"."items") = 'array')
);
--> statement-breakpoint
CREATE TABLE "academic_substitutes" (
	"id" text PRIMARY KEY NOT NULL,
	"cover_date" date NOT NULL,
	"term" text NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"period_no" integer NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"teacher_id" text DEFAULT '' NOT NULL,
	"substitute_id" text NOT NULL,
	"status" text DEFAULT 'Assigned' NOT NULL,
	"added_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_substitutes_status_ck" CHECK ("academic_substitutes"."status" in ('Assigned', 'Done')),
	CONSTRAINT "academic_substitutes_teacher_ck" CHECK ("academic_substitutes"."substitute_id" <> "academic_substitutes"."teacher_id")
);
--> statement-breakpoint
CREATE TABLE "academic_weekly_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"month" text NOT NULL,
	"week" text NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"rows" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"added_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_weekly_plans_term_ck" CHECK ("academic_weekly_plans"."term" in ('Mid Term', 'Final Term'))
);
--> statement-breakpoint
ALTER TABLE "attendance" ADD COLUMN "class_name" text;--> statement-breakpoint
ALTER TABLE "attendance" ADD COLUMN "section" text;--> statement-breakpoint
ALTER TABLE "academic_extra_classes" ADD CONSTRAINT "academic_extra_classes_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_meetings" ADD CONSTRAINT "academic_meetings_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_substitutes" ADD CONSTRAINT "academic_substitutes_substitute_id_employees_employee_id_fk" FOREIGN KEY ("substitute_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_substitutes" ADD CONSTRAINT "academic_substitutes_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_weekly_plans" ADD CONSTRAINT "academic_weekly_plans_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_substitutes_teacher_uq" ON "academic_substitutes" USING btree ("cover_date","period_no","substitute_id") WHERE "academic_substitutes"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_substitutes_class_uq" ON "academic_substitutes" USING btree ("cover_date","period_no","class_name","section") WHERE "academic_substitutes"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_weekly_plans_uq" ON "academic_weekly_plans" USING btree ("class_name","section","month","week") WHERE "academic_weekly_plans"."archived_at" is null;