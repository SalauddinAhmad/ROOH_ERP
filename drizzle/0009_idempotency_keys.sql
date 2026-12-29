ALTER TABLE "fee_receipts" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "money_entries" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "fee_receipts" ADD CONSTRAINT "fee_receipts_idempotency_key_unique" UNIQUE("idempotency_key");--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_idempotency_key_unique" UNIQUE("idempotency_key");