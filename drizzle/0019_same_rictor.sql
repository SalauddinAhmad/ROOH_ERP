CREATE TABLE "fee_discount_types" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fee_facilities" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"recurring" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"added_by" text NOT NULL,
	"approved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_facilities_amount_ck" CHECK ("fee_facilities"."amount" >= 0),
	CONSTRAINT "fee_facilities_approver_ck" CHECK ("fee_facilities"."approved_by" is null or "fee_facilities"."approved_by" <> "fee_facilities"."added_by")
);
--> statement-breakpoint
CREATE TABLE "fee_facility_members" (
	"student_id" text NOT NULL,
	"facility_id" text NOT NULL,
	"since" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_facility_members_student_id_facility_id_pk" PRIMARY KEY("student_id","facility_id")
);
--> statement-breakpoint
CREATE TABLE "fee_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"grace_days" integer DEFAULT 5 NOT NULL,
	"sms_provider" text DEFAULT 'Not connected' NOT NULL,
	"sms_sender_id" text DEFAULT 'ROOH' NOT NULL,
	"sms_api_url" text DEFAULT '' NOT NULL,
	"due_template" text NOT NULL,
	"sms_profiles" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_settings_grace_ck" CHECK ("fee_settings"."grace_days" between 0 and 90)
);
--> statement-breakpoint
ALTER TABLE "fee_concessions" ADD COLUMN "archived" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fee_facility_members" ADD CONSTRAINT "fee_facility_members_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_facility_members" ADD CONSTRAINT "fee_facility_members_facility_id_fee_facilities_id_fk" FOREIGN KEY ("facility_id") REFERENCES "public"."fee_facilities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fee_discount_types_name_uq" ON "fee_discount_types" USING btree (lower("name")) WHERE "fee_discount_types"."archived" = false;--> statement-breakpoint
CREATE UNIQUE INDEX "fee_facilities_name_uq" ON "fee_facilities" USING btree (lower("name"));