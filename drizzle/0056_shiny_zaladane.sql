CREATE TABLE "finance_heads" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"parent" text DEFAULT '' NOT NULL,
	"type" text NOT NULL,
	"price" numeric(12, 2) DEFAULT '0' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finance_heads_type_ck" CHECK (("finance_heads"."kind" = 'income' and "finance_heads"."type" in ('Student','General') and "finance_heads"."parent" = '') or ("finance_heads"."kind" = 'expense' and "finance_heads"."type" in ('OPEX','CAPEX'))),
	CONSTRAINT "finance_heads_price_ck" CHECK ("finance_heads"."price" >= 0)
);
--> statement-breakpoint
ALTER TABLE "transfer_entries" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "finance_heads" ADD CONSTRAINT "finance_heads_created_by_employees_employee_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("employee_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "finance_heads_name_uq" ON "finance_heads" USING btree ("kind",lower("parent"),lower("name"));--> statement-breakpoint
ALTER TABLE "transfer_entries" ADD CONSTRAINT "transfer_entries_idempotency_key_unique" UNIQUE("idempotency_key");