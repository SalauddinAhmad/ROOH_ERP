CREATE TABLE "guardian_delete_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"student_id" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	CONSTRAINT "guardian_delete_status_ck" CHECK ("guardian_delete_requests"."status" in ('Pending','Approved','Rejected')),
	CONSTRAINT "guardian_delete_reason_ck" CHECK (length("guardian_delete_requests"."reason") between 5 and 500)
);
--> statement-breakpoint
ALTER TABLE "guardian_delete_requests" ADD CONSTRAINT "guardian_delete_requests_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "guardian_delete_one_pending" ON "guardian_delete_requests" USING btree ("student_id") WHERE "guardian_delete_requests"."status" = 'Pending';