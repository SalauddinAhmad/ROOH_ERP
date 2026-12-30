CREATE TABLE "fee_amounts" (
	"id" text PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"branch_id" text DEFAULT '' NOT NULL,
	"type_name" text NOT NULL,
	"class_name" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"recurring" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_amounts_scope_ck" CHECK ("fee_amounts"."scope" in ('Global','Specific')),
	CONSTRAINT "fee_amounts_amount_ck" CHECK ("fee_amounts"."amount" >= 0),
	CONSTRAINT "fee_amounts_class_ck" CHECK ("fee_amounts"."scope" = 'Global' or length("fee_amounts"."class_name") > 0)
);
--> statement-breakpoint
CREATE TABLE "fee_types" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"added_by" text NOT NULL,
	"approved_by" text,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_types_approver_ck" CHECK ("fee_types"."approved_by" is null or "fee_types"."approved_by" <> "fee_types"."added_by")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "fee_types_name_uq" ON "fee_types" USING btree (lower("name")) WHERE "fee_types"."archived" = false;