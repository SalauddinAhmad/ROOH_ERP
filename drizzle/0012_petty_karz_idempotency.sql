ALTER TABLE "karz_repayments" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "petty_advances" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "petty_lines" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "karz_repayments" ADD CONSTRAINT "karz_repayments_idempotency_key_unique" UNIQUE("idempotency_key");--> statement-breakpoint
ALTER TABLE "petty_advances" ADD CONSTRAINT "petty_advances_idempotency_key_unique" UNIQUE("idempotency_key");--> statement-breakpoint
ALTER TABLE "petty_lines" ADD CONSTRAINT "petty_lines_idempotency_key_unique" UNIQUE("idempotency_key");