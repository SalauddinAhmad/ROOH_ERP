CREATE TABLE "academic_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"term" text NOT NULL,
	"task_date" date NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"subject" text NOT NULL,
	"title" text NOT NULL,
	"details" text DEFAULT '' NOT NULL,
	"full_marks" integer NOT NULL,
	"marks" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"archived_at" timestamp with time zone,
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "academic_tasks_kind_ck" CHECK ("academic_tasks"."kind" in ('Home Work', 'Class Work', 'Class Test', 'Term Project')),
	CONSTRAINT "academic_tasks_term_ck" CHECK ("academic_tasks"."term" in ('Mid Term', 'Final Term')),
	CONSTRAINT "academic_tasks_full_ck" CHECK ("academic_tasks"."full_marks" > 0)
);
--> statement-breakpoint
CREATE TABLE "exam_monthly_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_monthly_dates_ck" CHECK ("exam_monthly_reports"."to_date" >= "exam_monthly_reports"."from_date")
);
--> statement-breakpoint
CREATE TABLE "exam_promotions" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"promotion_type" text NOT NULL,
	"from_session" text NOT NULL,
	"from_class" text NOT NULL,
	"from_section" text NOT NULL,
	"to_session" text NOT NULL,
	"to_class" text NOT NULL,
	"to_section" text NOT NULL,
	"decided_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_promotions_type_ck" CHECK ("exam_promotions"."promotion_type" in ('Passed', 'Failed', 'Conditional'))
);
--> statement-breakpoint
ALTER TABLE "exam_schedules" ADD COLUMN "file_name" text;--> statement-breakpoint
ALTER TABLE "exam_schedules" ADD COLUMN "file_type" text;--> statement-breakpoint
ALTER TABLE "exam_schedules" ADD COLUMN "file_size" integer;--> statement-breakpoint
ALTER TABLE "exam_schedules" ADD COLUMN "file_data" text;--> statement-breakpoint
ALTER TABLE "academic_tasks" ADD CONSTRAINT "academic_tasks_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_monthly_reports" ADD CONSTRAINT "exam_monthly_reports_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_promotions" ADD CONSTRAINT "exam_promotions_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_promotions" ADD CONSTRAINT "exam_promotions_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_tasks_class_idx" ON "academic_tasks" USING btree ("term","class_name","section");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_monthly_period_uq" ON "exam_monthly_reports" USING btree ("term","class_name","section","from_date","to_date") WHERE "exam_monthly_reports"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "exam_promotions_student_session_uq" ON "exam_promotions" USING btree ("student_id","to_session");
--> statement-breakpoint
CREATE TRIGGER "exam_weights_set_updated_at" BEFORE UPDATE ON "exam_weights" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "exam_grade_bands_set_updated_at" BEFORE UPDATE ON "exam_grade_bands" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "exam_class_perf_set_updated_at" BEFORE UPDATE ON "exam_class_perf" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "student_behaviour_set_updated_at" BEFORE UPDATE ON "student_behaviour" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "exam_publications_set_updated_at" BEFORE UPDATE ON "exam_publications" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "exam_eligibility_set_updated_at" BEFORE UPDATE ON "exam_eligibility" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "temp_passes_set_updated_at" BEFORE UPDATE ON "temp_passes" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "exam_schedules_set_updated_at" BEFORE UPDATE ON "exam_schedules" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "academic_tasks_set_updated_at" BEFORE UPDATE ON "academic_tasks" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "exam_monthly_reports_set_updated_at" BEFORE UPDATE ON "exam_monthly_reports" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "exam_promotions_set_updated_at" BEFORE UPDATE ON "exam_promotions" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
