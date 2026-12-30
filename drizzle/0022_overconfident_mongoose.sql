DROP INDEX "exam_marks_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "exam_marks_uq" ON "exam_marks" USING btree ("student_id",coalesce("session_id", ''),"term","subject");--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_status_ck" CHECK ("attendance"."status" in ('present','absent','late','leave'));--> statement-breakpoint
ALTER TABLE "exam_marks" ADD CONSTRAINT "exam_marks_full_ck" CHECK ("exam_marks"."full_marks" > 0);--> statement-breakpoint
ALTER TABLE "exam_marks" ADD CONSTRAINT "exam_marks_range_ck" CHECK ("exam_marks"."marks" is null or ("exam_marks"."marks" >= 0 and "exam_marks"."marks" <= "exam_marks"."full_marks"));