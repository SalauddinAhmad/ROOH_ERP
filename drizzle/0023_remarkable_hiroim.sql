CREATE TABLE "exam_class_perf" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"subject" text NOT NULL,
	"student_id" text NOT NULL,
	"marks" numeric(4, 2) NOT NULL,
	"entered_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_class_perf_range_ck" CHECK ("exam_class_perf"."marks" >= 0 and "exam_class_perf"."marks" <= 10)
);
--> statement-breakpoint
CREATE TABLE "exam_eligibility" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"student_id" text NOT NULL,
	"status" text NOT NULL,
	"decided_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_eligibility_status_ck" CHECK ("exam_eligibility"."status" in ('Pending', 'Approved', 'Rejected'))
);
--> statement-breakpoint
CREATE TABLE "exam_grade_bands" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"scope" text DEFAULT '' NOT NULL,
	"grade" text NOT NULL,
	"min_mark" numeric(5, 2) NOT NULL,
	"max_mark" numeric(5, 2) NOT NULL,
	"point" numeric(3, 2) NOT NULL,
	"remark" text,
	"active" boolean DEFAULT true NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_grade_bands_range_ck" CHECK ("exam_grade_bands"."min_mark" >= 0 and "exam_grade_bands"."max_mark" <= 100 and "exam_grade_bands"."min_mark" <= "exam_grade_bands"."max_mark"),
	CONSTRAINT "exam_grade_bands_point_ck" CHECK ("exam_grade_bands"."point" >= 0)
);
--> statement-breakpoint
CREATE TABLE "exam_publications" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_schedules" (
	"id" text PRIMARY KEY NOT NULL,
	"exam_type" text NOT NULL,
	"class_name" text NOT NULL,
	"title" text NOT NULL,
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_weights" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"class_name" text NOT NULL,
	"subject" text NOT NULL,
	"exam" integer NOT NULL,
	"ct" integer NOT NULL,
	"cw" integer NOT NULL,
	"hw" integer NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_weights_total_ck" CHECK ("exam_weights"."exam" + "exam_weights"."ct" + "exam_weights"."cw" + "exam_weights"."hw" = 100),
	CONSTRAINT "exam_weights_parts_ck" CHECK ("exam_weights"."exam" >= 0 and "exam_weights"."ct" >= 0 and "exam_weights"."cw" >= 0 and "exam_weights"."hw" >= 0)
);
--> statement-breakpoint
CREATE TABLE "student_behaviour" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"student_id" text NOT NULL,
	"punctuality" text DEFAULT '' NOT NULL,
	"behavior" text DEFAULT '' NOT NULL,
	"cleanliness" text DEFAULT '' NOT NULL,
	"handwriting" text DEFAULT '' NOT NULL,
	"comments" text DEFAULT '' NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_behaviour_punctuality_ck" CHECK ("student_behaviour"."punctuality" in ('', 'Excellent', 'Very Good', 'Good', 'Needs Improvement')),
	CONSTRAINT "student_behaviour_behavior_ck" CHECK ("student_behaviour"."behavior" in ('', 'Excellent', 'Very Good', 'Good', 'Needs Improvement')),
	CONSTRAINT "student_behaviour_cleanliness_ck" CHECK ("student_behaviour"."cleanliness" in ('', 'Excellent', 'Very Good', 'Good', 'Needs Improvement')),
	CONSTRAINT "student_behaviour_handwriting_ck" CHECK ("student_behaviour"."handwriting" in ('', 'Excellent', 'Very Good', 'Good', 'Needs Improvement'))
);
--> statement-breakpoint
CREATE TABLE "temp_passes" (
	"id" text PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"student_id" text NOT NULL,
	"exam" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"requested_by" text NOT NULL,
	"decided_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "temp_passes_dates_ck" CHECK ("temp_passes"."end_date" >= "temp_passes"."start_date"),
	CONSTRAINT "temp_passes_status_ck" CHECK ("temp_passes"."status" in ('Pending', 'Approved', 'Rejected')),
	CONSTRAINT "temp_passes_maker_not_checker_ck" CHECK ("temp_passes"."decided_by" is null or "temp_passes"."decided_by" <> "temp_passes"."requested_by")
);
--> statement-breakpoint
ALTER TABLE "exam_class_perf" ADD CONSTRAINT "exam_class_perf_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_class_perf" ADD CONSTRAINT "exam_class_perf_entered_by_employees_employee_id_fk" FOREIGN KEY ("entered_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_eligibility" ADD CONSTRAINT "exam_eligibility_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_eligibility" ADD CONSTRAINT "exam_eligibility_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_grade_bands" ADD CONSTRAINT "exam_grade_bands_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_publications" ADD CONSTRAINT "exam_publications_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_schedules" ADD CONSTRAINT "exam_schedules_added_by_employees_employee_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_weights" ADD CONSTRAINT "exam_weights_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_behaviour" ADD CONSTRAINT "student_behaviour_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_behaviour" ADD CONSTRAINT "student_behaviour_updated_by_employees_employee_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temp_passes" ADD CONSTRAINT "temp_passes_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temp_passes" ADD CONSTRAINT "temp_passes_requested_by_employees_employee_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temp_passes" ADD CONSTRAINT "temp_passes_decided_by_employees_employee_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "exam_class_perf_uq" ON "exam_class_perf" USING btree ("term","student_id","subject");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_eligibility_uq" ON "exam_eligibility" USING btree ("term","student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_grade_bands_active_grade_uq" ON "exam_grade_bands" USING btree ("scope","grade") WHERE "exam_grade_bands"."active";--> statement-breakpoint
CREATE UNIQUE INDEX "exam_publications_uq" ON "exam_publications" USING btree ("term","class_name","section");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_weights_class_subject_uq" ON "exam_weights" USING btree ("class_name","subject");--> statement-breakpoint
CREATE UNIQUE INDEX "student_behaviour_uq" ON "student_behaviour" USING btree ("term","student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "temp_passes_open_uq" ON "temp_passes" USING btree ("student_id","term") WHERE "temp_passes"."status" <> 'Rejected';