-- Append-only guards for money and audit history.
-- finance_ledger and audit_log may only grow: no UPDATE, no DELETE, no TRUNCATE.
-- A correction is a new reversal row whose reverses_id points at the original row.
-- Applies to every writer, including a direct SQL session, not only the application code.

CREATE OR REPLACE FUNCTION rooh_refuse_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% on % is refused: this table is append-only', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER finance_ledger_no_update_delete
  BEFORE UPDATE OR DELETE ON "finance_ledger"
  FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();

CREATE TRIGGER finance_ledger_no_truncate
  BEFORE TRUNCATE ON "finance_ledger"
  FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();

CREATE TRIGGER audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION rooh_refuse_change();

CREATE TRIGGER audit_log_no_truncate
  BEFORE TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION rooh_refuse_change();

-- Maker is never checker. The person who entered or collected money cannot approve it.
-- NULL checker (still pending) is allowed. NOT VALID: checks every new row, and does not
-- fail the deploy on an old row. Run VALIDATE CONSTRAINT after the live data is checked.
ALTER TABLE "money_entries"
  ADD CONSTRAINT "money_entries_maker_not_checker_ck"
  CHECK ("checked_by" IS NULL OR "checked_by" <> "by_id") NOT VALID;

ALTER TABLE "fee_receipts"
  ADD CONSTRAINT "fee_receipts_maker_not_checker_ck"
  CHECK ("decided_by" IS NULL OR "decided_by" <> "collected_by") NOT VALID;

-- A reversal must point at a real ledger row. NOT VALID checks new rows without failing on any
-- older row that might not match, so the migration cannot block a deploy on existing data.
ALTER TABLE "finance_ledger"
  ADD CONSTRAINT "finance_ledger_reverses_fk"
  FOREIGN KEY ("reverses_id") REFERENCES "finance_ledger"("id") NOT VALID;
