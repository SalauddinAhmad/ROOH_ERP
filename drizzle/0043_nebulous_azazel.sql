ALTER TABLE "budgets" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_idempotency_key_unique" UNIQUE("idempotency_key");