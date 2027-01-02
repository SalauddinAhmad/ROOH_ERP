CREATE TABLE "hr_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"department" text NOT NULL,
	"class_name" text NOT NULL,
	"section" text NOT NULL,
	"teacher_id" text NOT NULL,
	"file_name" text,
	"file_type" text,
	"file_size" integer,
	"file_data" text,
	"created_by" text DEFAULT '' NOT NULL,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_feedback_term_ck" CHECK ("hr_feedback"."term" in ('Mid Term','Final Term')),
	CONSTRAINT "hr_feedback_file_ck" CHECK ("hr_feedback"."file_data" is not null)
);
--> statement-breakpoint
ALTER TABLE "hr_evaluations" DROP CONSTRAINT "hr_evals_no_self_ck";--> statement-breakpoint
ALTER TABLE "hr_evaluations" DROP CONSTRAINT "hr_evals_decision_ck";--> statement-breakpoint
DROP INDEX "hr_evals_once_uq";--> statement-breakpoint
ALTER TABLE "hr_evaluations" ADD COLUMN "comment" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hr_evaluations" ADD COLUMN "share_date" date;--> statement-breakpoint
ALTER TABLE "hr_evaluations" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hr_evaluations" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "hr_tasks" ADD COLUMN "remark" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hr_tasks" ADD COLUMN "done_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hr_tasks" ADD COLUMN "assigned_on" date DEFAULT CURRENT_DATE NOT NULL;--> statement-breakpoint
ALTER TABLE "hr_tasks" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hr_tasks" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "department" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "care_of" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "received_on" date;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "feedback" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "evaluator_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "evaluation" jsonb;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "file_name" text;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "file_type" text;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "file_size" integer;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "file_data" text;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "created_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rec_applicants" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "rec_requests" ADD COLUMN "requester" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_requests" ADD COLUMN "designation" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_requests" ADD COLUMN "department" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rec_requests" ADD COLUMN "decided_by" text;--> statement-breakpoint
ALTER TABLE "rec_requests" ADD COLUMN "decided_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "hr_feedback_teacher_idx" ON "hr_feedback" USING btree ("teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_evals_once_uq" ON "hr_evaluations" USING btree ("kind",upper("target_id"),upper("by_id"),"month") WHERE "hr_evaluations"."archived_at" is null;--> statement-breakpoint
ALTER TABLE "hr_evaluations" ADD CONSTRAINT "hr_evals_no_self_ck" CHECK (upper("hr_evaluations"."target_id") <> upper("hr_evaluations"."by_id"));--> statement-breakpoint
ALTER TABLE "hr_evaluations" ADD CONSTRAINT "hr_evals_decision_ck" CHECK ((("hr_evaluations"."approval" = 'Pending') = ("hr_evaluations"."decided_by" is null))
        and ("hr_evaluations"."decided_by" is null or (upper("hr_evaluations"."decided_by") <> upper("hr_evaluations"."by_id")
          and upper("hr_evaluations"."decided_by") <> upper("hr_evaluations"."target_id"))));--> statement-breakpoint
ALTER TABLE "rec_requests" ADD CONSTRAINT "rec_requests_no_self_ck" CHECK ("rec_requests"."decided_by" is null or upper("rec_requests"."decided_by") <> upper("rec_requests"."requested_by"));