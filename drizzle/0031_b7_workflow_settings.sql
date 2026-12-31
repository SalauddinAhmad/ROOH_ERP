CREATE TABLE "st_att_periods" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"session_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "st_att_periods_time_ck" CHECK ("st_att_periods"."start_time" ~ '^[0-2][0-9]:[0-5][0-9]$' and "st_att_periods"."end_time" ~ '^[0-2][0-9]:[0-5][0-9]$' and "st_att_periods"."end_time" > "st_att_periods"."start_time")
);
--> statement-breakpoint
CREATE TABLE "st_id_prefixes" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"prefix" text NOT NULL,
	"session_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "st_id_prefixes_type_ck" CHECK ("st_id_prefixes"."type" in ('Employee','Student')),
	CONSTRAINT "st_id_prefixes_prefix_ck" CHECK ("st_id_prefixes"."prefix" ~ '^[A-Z0-9-]{2,15}$')
);
--> statement-breakpoint
CREATE TABLE "st_schools" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "st_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "st_sessions_name_unique" UNIQUE("name"),
	CONSTRAINT "st_sessions_dates_ck" CHECK ("st_sessions"."ends_on" > "st_sessions"."starts_on")
);
--> statement-breakpoint
CREATE TABLE "st_write_keys" (
	"key" text PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"fingerprint" text NOT NULL,
	"result_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wf_assignments" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_id" text NOT NULL,
	"role" text NOT NULL,
	"scope" text DEFAULT 'school' NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"acting" boolean DEFAULT false NOT NULL,
	"dsl" boolean DEFAULT false NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wf_assignments_role_ck" CHECK ("wf_assignments"."role" in ('CHAIRMAN', 'PRINCIPAL', 'SECTION_HEAD', 'HEAD_OF_HIFZ', 'RESIDENTIAL_SUPERVISOR', 'ADMIN_OFFICER', 'ACCOUNTS_OFFICER', 'PARENT_SERVICE_LEAD', 'CLASS_TEACHER', 'SUBJECT_TEACHER', 'HIFZ_TEACHER', 'QUALITY_REVIEWER')),
	CONSTRAINT "wf_assignments_dates_ck" CHECK ("wf_assignments"."ends_on" is null or "wf_assignments"."ends_on" >= "wf_assignments"."starts_on")
);
--> statement-breakpoint
CREATE TABLE "wf_audit" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"field" text NOT NULL,
	"old_value" text DEFAULT '' NOT NULL,
	"new_value" text DEFAULT '' NOT NULL,
	"by_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "wf_evidence" (
	"id" text PRIMARY KEY NOT NULL,
	"task_id" text NOT NULL,
	"type" text NOT NULL,
	"value" text NOT NULL,
	"by_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"fingerprint" text NOT NULL,
	"idempotency_key" text NOT NULL,
	CONSTRAINT "wf_evidence_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "wf_evidence_type_ck" CHECK ("wf_evidence"."type" in ('none', 'note', 'checklist', 'number', 'file', 'linked_record')),
	CONSTRAINT "wf_evidence_value_ck" CHECK (length("wf_evidence"."value") > 0)
);
--> statement-breakpoint
CREATE TABLE "wf_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"requester_id" text NOT NULL,
	"priority" text DEFAULT 'routine' NOT NULL,
	"confidentiality" text DEFAULT 'normal' NOT NULL,
	"approver_role" text,
	"approval_status" text DEFAULT 'none' NOT NULL,
	"approval_by_id" text,
	"approval_at" timestamp with time zone,
	"approval_comment" text,
	"approved_hash" text,
	"ack_to_role" text,
	"ack_status" text DEFAULT 'none' NOT NULL,
	"ack_seen_at" timestamp with time zone,
	"ack_at" timestamp with time zone,
	"ack_by_id" text,
	"ack_comment" text,
	"closed" boolean DEFAULT false NOT NULL,
	"fingerprint" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wf_requests_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "wf_requests_type_ck" CHECK ("wf_requests"."type" in ('absence', 'leave', 'purchase', 'complaint', 'incident', 'discount', 'warning')),
	CONSTRAINT "wf_requests_priority_ck" CHECK ("wf_requests"."priority" in ('routine', 'important', 'urgent')),
	CONSTRAINT "wf_requests_confidentiality_ck" CHECK ("wf_requests"."confidentiality" in ('normal', 'restricted_hr', 'restricted_finance', 'restricted_safety')),
	CONSTRAINT "wf_requests_approval_ck" CHECK ("wf_requests"."approval_status" in ('none', 'pending', 'approved', 'rejected', 'returned_for_change')),
	CONSTRAINT "wf_requests_ack_ck" CHECK ("wf_requests"."ack_status" in ('none', 'pending', 'seen', 'acknowledged')),
	CONSTRAINT "wf_requests_approver_ck" CHECK ("wf_requests"."approver_role" is null or "wf_requests"."approver_role" in ('CHAIRMAN', 'PRINCIPAL', 'SECTION_HEAD', 'HEAD_OF_HIFZ', 'RESIDENTIAL_SUPERVISOR', 'ADMIN_OFFICER', 'ACCOUNTS_OFFICER', 'PARENT_SERVICE_LEAD', 'CLASS_TEACHER', 'SUBJECT_TEACHER', 'HIFZ_TEACHER', 'QUALITY_REVIEWER')),
	CONSTRAINT "wf_requests_decided_ck" CHECK ("wf_requests"."approval_status" in ('none','pending') or ("wf_requests"."approval_by_id" is not null and "wf_requests"."approval_at" is not null)),
	CONSTRAINT "wf_requests_approved_hash_ck" CHECK ("wf_requests"."approval_status" <> 'approved' or "wf_requests"."approved_hash" is not null),
	CONSTRAINT "wf_requests_maker_checker_ck" CHECK ("wf_requests"."approval_by_id" is null or "wf_requests"."approval_by_id" <> "wf_requests"."requester_id")
);
--> statement-breakpoint
CREATE TABLE "wf_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"template_id" text,
	"request_id" text,
	"title" text NOT NULL,
	"expected" text DEFAULT '' NOT NULL,
	"role" text NOT NULL,
	"assignee_id" text NOT NULL,
	"due_on" date NOT NULL,
	"priority" text DEFAULT 'routine' NOT NULL,
	"confidentiality" text DEFAULT 'normal' NOT NULL,
	"task_status" text DEFAULT 'open' NOT NULL,
	"ack_status" text DEFAULT 'none' NOT NULL,
	"approval_status" text DEFAULT 'none' NOT NULL,
	"reviewer_role" text,
	"approval_by_id" text,
	"approval_at" timestamp with time zone,
	"review_comment" text,
	"note" text DEFAULT '' NOT NULL,
	"blocked_reason" text,
	"blocked_told" text,
	"blocked_since" timestamp with time zone,
	"evidence_type" text DEFAULT 'note' NOT NULL,
	"evidence_required" boolean DEFAULT true NOT NULL,
	"source" text DEFAULT 'template' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wf_tasks_role_ck" CHECK ("wf_tasks"."role" in ('CHAIRMAN', 'PRINCIPAL', 'SECTION_HEAD', 'HEAD_OF_HIFZ', 'RESIDENTIAL_SUPERVISOR', 'ADMIN_OFFICER', 'ACCOUNTS_OFFICER', 'PARENT_SERVICE_LEAD', 'CLASS_TEACHER', 'SUBJECT_TEACHER', 'HIFZ_TEACHER', 'QUALITY_REVIEWER')),
	CONSTRAINT "wf_tasks_reviewer_ck" CHECK ("wf_tasks"."reviewer_role" is null or "wf_tasks"."reviewer_role" in ('CHAIRMAN', 'PRINCIPAL', 'SECTION_HEAD', 'HEAD_OF_HIFZ', 'RESIDENTIAL_SUPERVISOR', 'ADMIN_OFFICER', 'ACCOUNTS_OFFICER', 'PARENT_SERVICE_LEAD', 'CLASS_TEACHER', 'SUBJECT_TEACHER', 'HIFZ_TEACHER', 'QUALITY_REVIEWER')),
	CONSTRAINT "wf_tasks_status_ck" CHECK ("wf_tasks"."task_status" in ('open', 'in_progress', 'blocked', 'submitted', 'returned', 'verified', 'cancelled')),
	CONSTRAINT "wf_tasks_ack_ck" CHECK ("wf_tasks"."ack_status" in ('none', 'pending', 'seen', 'acknowledged')),
	CONSTRAINT "wf_tasks_approval_ck" CHECK ("wf_tasks"."approval_status" in ('none', 'pending', 'approved', 'rejected', 'returned_for_change')),
	CONSTRAINT "wf_tasks_priority_ck" CHECK ("wf_tasks"."priority" in ('routine', 'important', 'urgent')),
	CONSTRAINT "wf_tasks_confidentiality_ck" CHECK ("wf_tasks"."confidentiality" in ('normal', 'restricted_hr', 'restricted_finance', 'restricted_safety')),
	CONSTRAINT "wf_tasks_evidence_ck" CHECK ("wf_tasks"."evidence_type" in ('none', 'note', 'checklist', 'number', 'file', 'linked_record')),
	CONSTRAINT "wf_tasks_source_ck" CHECK ("wf_tasks"."source" in ('template','request')),
	CONSTRAINT "wf_tasks_maker_checker_ck" CHECK ("wf_tasks"."approval_by_id" is null or "wf_tasks"."approval_by_id" <> "wf_tasks"."assignee_id")
);
--> statement-breakpoint
CREATE TABLE "wf_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"name" text NOT NULL,
	"expected" text NOT NULL,
	"frequency" text DEFAULT 'daily' NOT NULL,
	"evidence_type" text DEFAULT 'note' NOT NULL,
	"evidence_required" boolean DEFAULT true NOT NULL,
	"reviewer_role" text,
	"retired" boolean DEFAULT false NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wf_templates_role_ck" CHECK ("wf_templates"."role" in ('CHAIRMAN', 'PRINCIPAL', 'SECTION_HEAD', 'HEAD_OF_HIFZ', 'RESIDENTIAL_SUPERVISOR', 'ADMIN_OFFICER', 'ACCOUNTS_OFFICER', 'PARENT_SERVICE_LEAD', 'CLASS_TEACHER', 'SUBJECT_TEACHER', 'HIFZ_TEACHER', 'QUALITY_REVIEWER')),
	CONSTRAINT "wf_templates_frequency_ck" CHECK ("wf_templates"."frequency" in ('daily','weekly')),
	CONSTRAINT "wf_templates_evidence_ck" CHECK ("wf_templates"."evidence_type" in ('none', 'note', 'checklist', 'number', 'file', 'linked_record')),
	CONSTRAINT "wf_templates_reviewer_ck" CHECK ("wf_templates"."reviewer_role" is null or "wf_templates"."reviewer_role" in ('CHAIRMAN', 'PRINCIPAL', 'SECTION_HEAD', 'HEAD_OF_HIFZ', 'RESIDENTIAL_SUPERVISOR', 'ADMIN_OFFICER', 'ACCOUNTS_OFFICER', 'PARENT_SERVICE_LEAD', 'CLASS_TEACHER', 'SUBJECT_TEACHER', 'HIFZ_TEACHER', 'QUALITY_REVIEWER'))
);
--> statement-breakpoint
ALTER TABLE "st_att_periods" ADD CONSTRAINT "st_att_periods_session_name_st_sessions_name_fk" FOREIGN KEY ("session_name") REFERENCES "public"."st_sessions"("name") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "st_id_prefixes" ADD CONSTRAINT "st_id_prefixes_session_name_st_sessions_name_fk" FOREIGN KEY ("session_name") REFERENCES "public"."st_sessions"("name") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_assignments" ADD CONSTRAINT "wf_assignments_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_assignments" ADD CONSTRAINT "wf_assignments_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_audit" ADD CONSTRAINT "wf_audit_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_evidence" ADD CONSTRAINT "wf_evidence_task_id_wf_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."wf_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_evidence" ADD CONSTRAINT "wf_evidence_by_id_employees_employee_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_requests" ADD CONSTRAINT "wf_requests_requester_id_employees_employee_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_requests" ADD CONSTRAINT "wf_requests_approval_by_id_employees_employee_id_fk" FOREIGN KEY ("approval_by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_requests" ADD CONSTRAINT "wf_requests_ack_by_id_employees_employee_id_fk" FOREIGN KEY ("ack_by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_tasks" ADD CONSTRAINT "wf_tasks_template_id_wf_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."wf_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_tasks" ADD CONSTRAINT "wf_tasks_request_id_wf_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."wf_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_tasks" ADD CONSTRAINT "wf_tasks_assignee_id_employees_employee_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_tasks" ADD CONSTRAINT "wf_tasks_approval_by_id_employees_employee_id_fk" FOREIGN KEY ("approval_by_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_tasks" ADD CONSTRAINT "wf_tasks_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_templates" ADD CONSTRAINT "wf_templates_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "st_att_periods_session_name_uq" ON "st_att_periods" USING btree ("session_name",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "st_id_prefixes_type_session_uq" ON "st_id_prefixes" USING btree ("type","session_name");--> statement-breakpoint
CREATE UNIQUE INDEX "st_schools_name_uq" ON "st_schools" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "st_sessions_one_active_uq" ON "st_sessions" USING btree ("active") WHERE "st_sessions"."active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "wf_assignments_one_holder_uq" ON "wf_assignments" USING btree ("role","scope") WHERE "wf_assignments"."ends_on" is null and "wf_assignments"."acting" = false;--> statement-breakpoint
CREATE INDEX "wf_audit_entity_idx" ON "wf_audit" USING btree ("entity","entity_id");
--> statement-breakpoint
-- Updated-at trigger
CREATE TRIGGER "wf_assignments_set_updated_at" BEFORE UPDATE ON "wf_assignments" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Updated-at trigger
CREATE TRIGGER "wf_templates_set_updated_at" BEFORE UPDATE ON "wf_templates" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Updated-at trigger
CREATE TRIGGER "wf_requests_set_updated_at" BEFORE UPDATE ON "wf_requests" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Updated-at trigger
CREATE TRIGGER "wf_tasks_set_updated_at" BEFORE UPDATE ON "wf_tasks" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Updated-at trigger
CREATE TRIGGER "st_schools_set_updated_at" BEFORE UPDATE ON "st_schools" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Updated-at trigger
CREATE TRIGGER "st_sessions_set_updated_at" BEFORE UPDATE ON "st_sessions" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Updated-at trigger
CREATE TRIGGER "st_id_prefixes_set_updated_at" BEFORE UPDATE ON "st_id_prefixes" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Updated-at trigger
CREATE TRIGGER "st_att_periods_set_updated_at" BEFORE UPDATE ON "st_att_periods" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
--> statement-breakpoint
-- Append-only
CREATE TRIGGER "wf_evidence_no_update_delete" BEFORE UPDATE OR DELETE ON "wf_evidence" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "wf_evidence_no_truncate" BEFORE TRUNCATE ON "wf_evidence" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
-- Append-only
CREATE TRIGGER "wf_audit_no_update_delete" BEFORE UPDATE OR DELETE ON "wf_audit" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "wf_audit_no_truncate" BEFORE TRUNCATE ON "wf_audit" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
-- Append-only
CREATE TRIGGER "st_write_keys_no_update_delete" BEFORE UPDATE OR DELETE ON "st_write_keys" FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "st_write_keys_no_truncate" BEFORE TRUNCATE ON "st_write_keys" FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();
