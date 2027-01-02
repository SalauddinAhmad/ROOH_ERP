ALTER TABLE "ops_requisitions" ADD COLUMN "doc_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "ops_pos_cs_supplier_uq" ON "ops_pos" USING btree ("cs_id","supplier_id");