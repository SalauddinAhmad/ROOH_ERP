CREATE TABLE "sms_gateways" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sender_id" text NOT NULL,
	"api_url" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sms_gateways_name_unique" UNIQUE("name"),
	CONSTRAINT "sms_gateway_https_ck" CHECK ("sms_gateways"."api_url" like 'https://%')
);
