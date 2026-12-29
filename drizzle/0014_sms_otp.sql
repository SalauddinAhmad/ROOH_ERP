CREATE TABLE "guardian_otps" (
	"student_id" text PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sms_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"provider" text DEFAULT 'Not connected' NOT NULL,
	"sender_id" text DEFAULT 'ROOH' NOT NULL,
	"api_url" text DEFAULT '' NOT NULL,
	"otp_minutes" integer DEFAULT 10 NOT NULL,
	"max_tries" integer DEFAULT 5 NOT NULL,
	"resend_seconds" integer DEFAULT 60 NOT NULL,
	"template" text DEFAULT 'Your ROOH login code is {code}. Valid for {minutes} minutes. Do not share it.' NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sms_otp_minutes_ck" CHECK ("sms_settings"."otp_minutes" between 1 and 30),
	CONSTRAINT "sms_max_tries_ck" CHECK ("sms_settings"."max_tries" between 1 and 10),
	CONSTRAINT "sms_resend_ck" CHECK ("sms_settings"."resend_seconds" between 0 and 600)
);
--> statement-breakpoint
ALTER TABLE "guardian_otps" ADD CONSTRAINT "guardian_otps_student_id_students_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("student_id") ON DELETE no action ON UPDATE no action;