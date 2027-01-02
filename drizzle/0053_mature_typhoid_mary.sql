CREATE TABLE "wf_notice_reads" (
	"employee_id" text NOT NULL,
	"request_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wf_notice_reads_employee_id_request_id_pk" PRIMARY KEY("employee_id","request_id")
);
--> statement-breakpoint
ALTER TABLE "wf_tasks" DROP CONSTRAINT "wf_tasks_source_ck";--> statement-breakpoint
ALTER TABLE "wf_audit" ALTER COLUMN "by_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "wf_evidence" ALTER COLUMN "by_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "wf_templates" ADD COLUMN "auto_check" text;--> statement-breakpoint
ALTER TABLE "wf_notice_reads" ADD CONSTRAINT "wf_notice_reads_employee_id_employees_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wf_notice_reads" ADD CONSTRAINT "wf_notice_reads_request_id_wf_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."wf_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wf_tasks_template_day_uq" ON "wf_tasks" USING btree ("template_id","due_on") WHERE "wf_tasks"."template_id" is not null;--> statement-breakpoint
CREATE INDEX "wf_tasks_assignee_idx" ON "wf_tasks" USING btree ("assignee_id","due_on");--> statement-breakpoint
ALTER TABLE "wf_tasks" ADD CONSTRAINT "wf_tasks_source_ck" CHECK ("wf_tasks"."source" in ('template','request','auto'));--> statement-breakpoint
ALTER TABLE "wf_templates" ADD CONSTRAINT "wf_templates_auto_ck" CHECK ("wf_templates"."auto_check" is null or "wf_templates"."auto_check" in ('student_attendance', 'diary'));