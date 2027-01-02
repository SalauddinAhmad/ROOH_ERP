DROP INDEX "exam_class_perf_uq";--> statement-breakpoint
DROP INDEX "exam_marks_uq";--> statement-breakpoint
DROP INDEX "student_behaviour_uq";--> statement-breakpoint
ALTER TABLE "exam_marks" ADD COLUMN "class_name" text;--> statement-breakpoint
ALTER TABLE "exam_marks" ADD COLUMN "section" text;--> statement-breakpoint
ALTER TABLE "student_behaviour" ADD COLUMN "class_name" text;--> statement-breakpoint
ALTER TABLE "student_behaviour" ADD COLUMN "section" text;--> statement-breakpoint
CREATE UNIQUE INDEX "exam_class_perf_uq" ON "exam_class_perf" USING btree ("term","student_id","class_name","subject");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_marks_uq" ON "exam_marks" USING btree ("student_id",coalesce("session_id", ''),coalesce("class_name", ''),"term","subject");--> statement-breakpoint
CREATE UNIQUE INDEX "student_behaviour_uq" ON "student_behaviour" USING btree ("term","student_id","class_name");