ALTER TABLE "lead_activities" DROP CONSTRAINT "lead_activities_kind_ck";--> statement-breakpoint
ALTER TABLE "lead_leads" DROP CONSTRAINT "lead_leads_applied_ck";--> statement-breakpoint
DROP INDEX "lead_leads_phone_uq";--> statement-breakpoint
ALTER TABLE "lead_leads" ADD COLUMN "assigned_to" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_leads" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lead_leads" ADD COLUMN "archived_by" text;--> statement-breakpoint
CREATE UNIQUE INDEX "lead_leads_phone_uq" ON "lead_leads" USING btree ("phone_norm") WHERE "lead_leads"."archived_at" is null;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_kind_ck" CHECK ("lead_activities"."kind" in ('Call','SMS','WhatsApp','Email','Meeting / Visit','Note','Stage','Created','Import'));--> statement-breakpoint
ALTER TABLE "lead_leads" ADD CONSTRAINT "lead_leads_applied_ck" CHECK ("lead_leads"."stage" <> 'Applied' or "lead_leads"."applicant_form_no" is not null);