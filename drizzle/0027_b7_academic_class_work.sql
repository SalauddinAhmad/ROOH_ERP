CREATE TABLE "academic_diary" (
	"id" text PRIMARY KEY NOT NULL,
	"entry_date" date NOT NULL,
	"term" text NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"student_id" text,
	"subject" text NOT NULL,
	"homework_id" text DEFAULT '' NOT NULL,
	"classwork_id" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"added_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_diary_term_ck" CHECK ("academic_diary"."term" in ('Mid Term', 'Final Term'))
);
--> statement-breakpoint
CREATE TABLE "academic_groups" (
	"id" text PRIMARY KEY NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"name" text NOT NULL,
	"subject" text NOT NULL,
	"topic" text DEFAULT '' NOT NULL,
	"members" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"added_by" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_groups_members_ck" CHECK (jsonb_typeof("academic_groups"."members") = 'array')
);
--> statement-breakpoint
CREATE TABLE "academic_lesson_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"class_name" text NOT NULL,
	"subject" text NOT NULL,
	"week" text NOT NULL,
	"chapter" text NOT NULL,
	"topic" text NOT NULL,
	"lesson" text DEFAULT '' NOT NULL,
	"duration" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"submitted_by" text,
	"submitted_on" date NOT NULL,
	"decided_by" text,
	"decided_on" date,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_lesson_plans_term_ck" CHECK ("academic_lesson_plans"."term" in ('Mid Term', 'Final Term')),
	CONSTRAINT "academic_lesson_plans_status_ck" CHECK ("academic_lesson_plans"."status" in ('Pending', 'Approved', 'Returned')),
	CONSTRAINT "academic_lesson_plans_decided_ck" CHECK ("academic_lesson_plans"."status" = 'Pending' or "academic_lesson_plans"."decided_by" is not null),
	CONSTRAINT "academic_lesson_plans_maker_checker_ck" CHECK ("academic_lesson_plans"."decided_by" is null or "academic_lesson_plans"."decided_by" <> "academic_lesson_plans"."submitted_by")
);
--> statement-breakpoint
ALTER TABLE "academic_diary" ADD CONSTRAINT "academic_diary_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_diary" ADD CONSTRAINT "academic_diary_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_groups" ADD CONSTRAINT "academic_groups_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_lesson_plans" ADD CONSTRAINT "academic_lesson_plans_submitted_by_employees_employee_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_lesson_plans" ADD CONSTRAINT "academic_lesson_plans_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_diary_class_idx" ON "academic_diary" USING btree ("class_name","section","entry_date");--> statement-breakpoint
CREATE INDEX "academic_diary_student_idx" ON "academic_diary" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "academic_groups_class_idx" ON "academic_groups" USING btree ("class_name","section","subject");--> statement-breakpoint
CREATE INDEX "academic_lesson_plans_class_idx" ON "academic_lesson_plans" USING btree ("term","class_name","subject");
--> statement-breakpoint
CREATE TRIGGER "academic_diary_set_updated_at" BEFORE UPDATE ON "academic_diary" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "academic_groups_set_updated_at" BEFORE UPDATE ON "academic_groups" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "academic_lesson_plans_set_updated_at" BEFORE UPDATE ON "academic_lesson_plans" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
