CREATE TABLE "applicants" (
	"form_no" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'Applied' NOT NULL,
	"session" text,
	"class_for" text,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "guardian_logins" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "applicants_status_idx" ON "applicants" USING btree ("status");