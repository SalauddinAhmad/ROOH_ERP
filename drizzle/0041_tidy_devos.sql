CREATE TABLE "calendar_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"audience" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_by" text DEFAULT '' NOT NULL,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_entries_kind_ck" CHECK ("calendar_entries"."kind" in ('Holiday','Exam','Event','Tour','Meeting')),
	CONSTRAINT "calendar_entries_title_ck" CHECK (length(trim("calendar_entries"."title")) between 1 and 120),
	CONSTRAINT "calendar_entries_dates_ck" CHECK ("calendar_entries"."to_date" between "calendar_entries"."from_date" and "calendar_entries"."from_date" + 120)
);
--> statement-breakpoint
DROP INDEX "fo_postal_ref_uq";--> statement-breakpoint
ALTER TABLE "fo_complaints" ADD COLUMN "file_data" text;--> statement-breakpoint
ALTER TABLE "fo_complaints" ADD COLUMN "created_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "fo_complaints" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fo_complaints" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "fo_events" ADD COLUMN "created_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "fo_events" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fo_events" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "fo_notices" ADD COLUMN "file_data" text;--> statement-breakpoint
ALTER TABLE "fo_notices" ADD COLUMN "created_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "fo_notices" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fo_notices" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "fo_postal" ADD COLUMN "file_data" text;--> statement-breakpoint
ALTER TABLE "fo_postal" ADD COLUMN "created_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "fo_postal" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fo_postal" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "fo_visitors" ADD COLUMN "created_by" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "fo_visitors" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fo_visitors" ADD COLUMN "archived_by" text;--> statement-breakpoint
CREATE INDEX "calendar_entries_from_idx" ON "calendar_entries" USING btree ("from_date");--> statement-breakpoint
CREATE UNIQUE INDEX "fo_postal_ref_uq" ON "fo_postal" USING btree ("kind",lower("ref")) WHERE "fo_postal"."archived_at" is null;