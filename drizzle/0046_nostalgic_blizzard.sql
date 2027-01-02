CREATE TABLE "branch_buildings" (
	"id" text PRIMARY KEY NOT NULL,
	"branch_id" text NOT NULL,
	"name" text NOT NULL,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "st_att_periods" DROP CONSTRAINT "st_att_periods_session_name_st_sessions_name_fk";
--> statement-breakpoint
ALTER TABLE "st_id_prefixes" DROP CONSTRAINT "st_id_prefixes_session_name_st_sessions_name_fk";
--> statement-breakpoint
DROP INDEX "st_att_periods_session_name_uq";--> statement-breakpoint
DROP INDEX "st_id_prefixes_type_session_uq";--> statement-breakpoint
DROP INDEX "st_schools_name_uq";--> statement-breakpoint
ALTER TABLE "st_att_periods" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "st_att_periods" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "st_id_prefixes" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "st_id_prefixes" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "st_schools" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "st_schools" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "st_sessions" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "st_sessions" ADD COLUMN "archived_by" text;--> statement-breakpoint
ALTER TABLE "branch_buildings" ADD CONSTRAINT "branch_buildings_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "branch_buildings_name_uq" ON "branch_buildings" USING btree ("branch_id",lower("name")) WHERE "branch_buildings"."archived_at" is null;--> statement-breakpoint
ALTER TABLE "st_att_periods" ADD CONSTRAINT "st_att_periods_session_name_st_sessions_name_fk" FOREIGN KEY ("session_name") REFERENCES "public"."st_sessions"("name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "st_id_prefixes" ADD CONSTRAINT "st_id_prefixes_session_name_st_sessions_name_fk" FOREIGN KEY ("session_name") REFERENCES "public"."st_sessions"("name") ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "st_att_periods_session_name_uq" ON "st_att_periods" USING btree ("session_name",lower("name")) WHERE "st_att_periods"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "st_id_prefixes_type_session_uq" ON "st_id_prefixes" USING btree ("type","session_name") WHERE "st_id_prefixes"."archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "st_schools_name_uq" ON "st_schools" USING btree (lower("name")) WHERE "st_schools"."archived_at" is null;