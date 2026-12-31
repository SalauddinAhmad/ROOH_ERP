CREATE TABLE "fo_complaints" (
	"id" text PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"type" text NOT NULL,
	"by" text NOT NULL,
	"mobile" text NOT NULL,
	"details" text NOT NULL,
	"status" text DEFAULT 'Open' NOT NULL,
	"resolution" text DEFAULT '' NOT NULL,
	"file_name" text,
	"file_type" text,
	"file_size" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fo_complaints_status_ck" CHECK ("fo_complaints"."status" in ('Open','In progress','Resolved')),
	CONSTRAINT "fo_complaints_resolved_ck" CHECK ("fo_complaints"."status" <> 'Resolved' or length(trim("fo_complaints"."resolution")) > 0),
	CONSTRAINT "fo_complaints_mobile_ck" CHECK ("fo_complaints"."mobile" ~ '^(\+?880|0)1[3-9][0-9]{8}$'),
	CONSTRAINT "fo_complaints_file_ck" CHECK ("fo_complaints"."file_size" is null or "fo_complaints"."file_size" between 1 and 5242880)
);
--> statement-breakpoint
CREATE TABLE "fo_events" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"date" date NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"venue" text NOT NULL,
	"organizer" text DEFAULT '' NOT NULL,
	"audience" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fo_events_time_ck" CHECK ("fo_events"."end_time" > "fo_events"."start_time"),
	CONSTRAINT "fo_events_type_ck" CHECK ("fo_events"."type" in ('Academic','Cultural','Sports','Religious','Meeting','Holiday','Other'))
);
--> statement-breakpoint
CREATE TABLE "fo_notices" (
	"id" text PRIMARY KEY NOT NULL,
	"audience" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"sms_status" text DEFAULT 'Not requested' NOT NULL,
	"file_name" text,
	"file_type" text,
	"file_size" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fo_notices_audience_ck" CHECK ("fo_notices"."audience" in ('Student','Academic','Admin')),
	CONSTRAINT "fo_notices_sms_ck" CHECK ("fo_notices"."sms_status" in ('Not requested','Waiting for SMS service')),
	CONSTRAINT "fo_notices_dates_ck" CHECK ("fo_notices"."to_date" >= "fo_notices"."from_date")
);
--> statement-breakpoint
CREATE TABLE "fo_postal" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"date" date NOT NULL,
	"from_party" text NOT NULL,
	"to_party" text NOT NULL,
	"ref" text NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"file_name" text,
	"file_type" text,
	"file_size" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fo_postal_kind_ck" CHECK ("fo_postal"."kind" in ('dispatch','receive')),
	CONSTRAINT "fo_postal_file_ck" CHECK ("fo_postal"."file_size" is null or "fo_postal"."file_size" between 1 and 5242880)
);
--> statement-breakpoint
CREATE TABLE "fo_visitors" (
	"id" text PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"name" text NOT NULL,
	"purpose" text NOT NULL,
	"mobile" text NOT NULL,
	"meet" text DEFAULT '' NOT NULL,
	"in_time" text NOT NULL,
	"out_time" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fo_visitors_times_ck" CHECK ("fo_visitors"."out_time" is null or "fo_visitors"."out_time" > "fo_visitors"."in_time"),
	CONSTRAINT "fo_visitors_mobile_ck" CHECK ("fo_visitors"."mobile" ~ '^(\+?880|0)1[3-9][0-9]{8}$')
);
--> statement-breakpoint
CREATE TABLE "hr_evaluations" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"target_id" text NOT NULL,
	"by_id" text NOT NULL,
	"month" text NOT NULL,
	"lines" jsonb NOT NULL,
	"score" integer NOT NULL,
	"band" text NOT NULL,
	"approval" text NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_evals_kind_ck" CHECK ("hr_evaluations"."kind" in ('teacher-hod','teacher-coord','hod-teacher','coord-teacher','admin-hr')),
	CONSTRAINT "hr_evals_no_self_ck" CHECK ("hr_evaluations"."target_id" <> "hr_evaluations"."by_id"),
	CONSTRAINT "hr_evals_month_ck" CHECK ("hr_evaluations"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "hr_evals_score_ck" CHECK ("hr_evaluations"."score" between 0 and 100),
	CONSTRAINT "hr_evals_band_ck" CHECK ("hr_evaluations"."band" in ('Excellent','Good','Fair','Poor')),
	CONSTRAINT "hr_evals_approval_ck" CHECK ("hr_evaluations"."approval" in ('Pending','Approved','Rejected')),
	CONSTRAINT "hr_evals_approval_kind_ck" CHECK (("hr_evaluations"."kind" = 'admin-hr') or ("hr_evaluations"."approval" = 'Approved')),
	CONSTRAINT "hr_evals_decision_ck" CHECK ((("hr_evaluations"."approval" = 'Pending') = ("hr_evaluations"."decided_by" is null))
        and ("hr_evaluations"."decided_by" is null or ("hr_evaluations"."decided_by" <> "hr_evaluations"."by_id" and "hr_evaluations"."decided_by" <> "hr_evaluations"."target_id")))
);
--> statement-breakpoint
CREATE TABLE "hr_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"due" date NOT NULL,
	"task" text NOT NULL,
	"priority" text DEFAULT 'Normal' NOT NULL,
	"assignee_id" text NOT NULL,
	"status" text DEFAULT 'To do' NOT NULL,
	"done_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_tasks_status_ck" CHECK ("hr_tasks"."status" in ('To do','In progress','Done')),
	CONSTRAINT "hr_tasks_priority_ck" CHECK ("hr_tasks"."priority" in ('Normal','High')),
	CONSTRAINT "hr_tasks_done_ck" CHECK (("hr_tasks"."status" = 'Done') = ("hr_tasks"."done_at" is not null)),
	CONSTRAINT "hr_tasks_text_ck" CHECK (length(trim("hr_tasks"."task")) between 1 and 300)
);
--> statement-breakpoint
CREATE TABLE "lead_activities" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" text NOT NULL,
	"kind" text NOT NULL,
	"outcome" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"by_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lead_activities_kind_ck" CHECK ("lead_activities"."kind" in ('Call','SMS','WhatsApp','Email','Meeting / Visit','Note')),
	CONSTRAINT "lead_activities_note_ck" CHECK ("lead_activities"."kind" <> 'Note' or length(trim("lead_activities"."note")) > 0)
);
--> statement-breakpoint
CREATE TABLE "lead_leads" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"campaign" text DEFAULT '' NOT NULL,
	"guardian" text NOT NULL,
	"phone" text NOT NULL,
	"phone_norm" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"child" text DEFAULT '' NOT NULL,
	"class_wanted" text DEFAULT '' NOT NULL,
	"area" text DEFAULT '' NOT NULL,
	"stage" text DEFAULT 'New' NOT NULL,
	"lost_reason" text DEFAULT '' NOT NULL,
	"next_follow_up" date,
	"applicant_form_no" text,
	"student_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lead_leads_stage_ck" CHECK ("lead_leads"."stage" in ('New','Contacted','Interested','Visit scheduled','Visited','Applied','Admitted','Lost')),
	CONSTRAINT "lead_leads_phone_ck" CHECK ("lead_leads"."phone_norm" ~ '^01[3-9][0-9]{8}$'),
	CONSTRAINT "lead_leads_guardian_ck" CHECK (length(trim("lead_leads"."guardian")) between 1 and 80),
	CONSTRAINT "lead_leads_lost_ck" CHECK ("lead_leads"."stage" <> 'Lost' or length(trim("lead_leads"."lost_reason")) > 0),
	CONSTRAINT "lead_leads_applied_ck" CHECK ("lead_leads"."stage" not in ('Applied','Admitted') or "lead_leads"."applicant_form_no" is not null),
	CONSTRAINT "lead_leads_admitted_ck" CHECK ("lead_leads"."stage" <> 'Admitted' or "lead_leads"."student_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "rec_applicants" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"apply_type" text NOT NULL,
	"applied_for" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"interview_scores" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"recommendation" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rec_applicants_status_ck" CHECK ("rec_applicants"."status" in ('Pending','Call for Interview','Interview Done','Recruited','Not Recruited')),
	CONSTRAINT "rec_applicants_apply_ck" CHECK ("rec_applicants"."apply_type" in ('Teacher','Staff','Administration')),
	CONSTRAINT "rec_applicants_rec_ck" CHECK ("rec_applicants"."recommendation" is null or "rec_applicants"."recommendation" in ('Recruit','Hold','Reject')),
	CONSTRAINT "rec_applicants_scores_ck" CHECK (jsonb_typeof("rec_applicants"."interview_scores") = 'object')
);
--> statement-breakpoint
CREATE TABLE "rec_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"count" integer NOT NULL,
	"deadline" date NOT NULL,
	"status" text DEFAULT 'Pending' NOT NULL,
	"requested_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rec_requests_type_ck" CHECK ("rec_requests"."type" in ('Academic','Admin','Support Staff')),
	CONSTRAINT "rec_requests_count_ck" CHECK ("rec_requests"."count" between 1 and 100),
	CONSTRAINT "rec_requests_status_ck" CHECK ("rec_requests"."status" in ('Pending','Approved','Rejected','Filled'))
);
--> statement-breakpoint
CREATE TABLE "write_keys" (
	"key" text PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"fingerprint" text NOT NULL,
	"result_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_lead_id_lead_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."lead_leads"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fo_events_venue_date_idx" ON "fo_events" USING btree (lower("venue"),"date");--> statement-breakpoint
CREATE UNIQUE INDEX "fo_postal_ref_uq" ON "fo_postal" USING btree ("kind",lower("ref"));--> statement-breakpoint
CREATE UNIQUE INDEX "hr_evals_once_uq" ON "hr_evaluations" USING btree ("kind","target_id","by_id","month");--> statement-breakpoint
CREATE INDEX "hr_evals_target_idx" ON "hr_evaluations" USING btree ("target_id","month");--> statement-breakpoint
CREATE INDEX "hr_tasks_assignee_idx" ON "hr_tasks" USING btree ("assignee_id","due");--> statement-breakpoint
CREATE INDEX "lead_activities_lead_idx" ON "lead_activities" USING btree ("lead_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "lead_leads_phone_uq" ON "lead_leads" USING btree ("phone_norm");
--> statement-breakpoint
CREATE TRIGGER "hr_evaluations_set_updated_at" BEFORE UPDATE ON "hr_evaluations" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "rec_requests_set_updated_at" BEFORE UPDATE ON "rec_requests" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "rec_applicants_set_updated_at" BEFORE UPDATE ON "rec_applicants" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "hr_tasks_set_updated_at" BEFORE UPDATE ON "hr_tasks" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "fo_complaints_set_updated_at" BEFORE UPDATE ON "fo_complaints" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "fo_postal_set_updated_at" BEFORE UPDATE ON "fo_postal" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "fo_visitors_set_updated_at" BEFORE UPDATE ON "fo_visitors" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "fo_notices_set_updated_at" BEFORE UPDATE ON "fo_notices" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "fo_events_set_updated_at" BEFORE UPDATE ON "fo_events" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "lead_leads_set_updated_at" BEFORE UPDATE ON "lead_leads" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
CREATE TRIGGER "write_keys_no_update_delete" BEFORE UPDATE OR DELETE ON "write_keys" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "write_keys_no_truncate" BEFORE TRUNCATE ON "write_keys" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "lead_activities_no_update_delete" BEFORE UPDATE OR DELETE ON "lead_activities" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "lead_activities_no_truncate" BEFORE TRUNCATE ON "lead_activities" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
