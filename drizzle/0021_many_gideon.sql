-- B5: finance guards kept in the database, not only in server code.
-- Every constraint is added NOT VALID: it checks each new row and never fails the deploy on
-- older rows. Run VALIDATE CONSTRAINT after the live data has been checked.

-- Maker is never checker for fee payments (same rule as fee_receipts in 0008).
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_maker_not_checker_ck"
  CHECK ("decided_by" IS NULL OR "decided_by" <> "collected_by") NOT VALID;--> statement-breakpoint

-- A ledger row is an 'in' or an 'out' and always has a positive amount. A reversal is a new row.
ALTER TABLE "finance_ledger" ADD CONSTRAINT "finance_ledger_direction_ck"
  CHECK ("direction" IN ('in','out')) NOT VALID;--> statement-breakpoint
ALTER TABLE "finance_ledger" ADD CONSTRAINT "finance_ledger_amount_ck"
  CHECK ("amount" > 0) NOT VALID;--> statement-breakpoint

-- updated_at is set by the database on every UPDATE, so no writer can leave it stale.
CREATE OR REPLACE FUNCTION rooh_set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "branches_set_updated_at" BEFORE UPDATE ON "branches" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "academic_sessions_set_updated_at" BEFORE UPDATE ON "academic_sessions" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "employees_set_updated_at" BEFORE UPDATE ON "employees" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "students_set_updated_at" BEFORE UPDATE ON "students" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "guardian_logins_set_updated_at" BEFORE UPDATE ON "guardian_logins" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "sms_settings_set_updated_at" BEFORE UPDATE ON "sms_settings" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "sms_gateways_set_updated_at" BEFORE UPDATE ON "sms_gateways" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "applicants_set_updated_at" BEFORE UPDATE ON "applicants" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "attendance_set_updated_at" BEFORE UPDATE ON "attendance" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_invoices_set_updated_at" BEFORE UPDATE ON "fee_invoices" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_payments_set_updated_at" BEFORE UPDATE ON "fee_payments" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "exam_marks_set_updated_at" BEFORE UPDATE ON "exam_marks" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "finance_settings_set_updated_at" BEFORE UPDATE ON "finance_settings" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "reconciliations_set_updated_at" BEFORE UPDATE ON "reconciliations" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "money_entries_set_updated_at" BEFORE UPDATE ON "money_entries" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "transfer_entries_set_updated_at" BEFORE UPDATE ON "transfer_entries" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "petty_advances_set_updated_at" BEFORE UPDATE ON "petty_advances" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "bills_set_updated_at" BEFORE UPDATE ON "bills" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "karz_loans_set_updated_at" BEFORE UPDATE ON "karz_loans" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_types_set_updated_at" BEFORE UPDATE ON "fee_types" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_amounts_set_updated_at" BEFORE UPDATE ON "fee_amounts" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_charges_set_updated_at" BEFORE UPDATE ON "fee_charges" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_discount_types_set_updated_at" BEFORE UPDATE ON "fee_discount_types" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_facilities_set_updated_at" BEFORE UPDATE ON "fee_facilities" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_facility_members_set_updated_at" BEFORE UPDATE ON "fee_facility_members" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_settings_set_updated_at" BEFORE UPDATE ON "fee_settings" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_concessions_set_updated_at" BEFORE UPDATE ON "fee_concessions" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "fee_receipts_set_updated_at" BEFORE UPDATE ON "fee_receipts" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "budgets_set_updated_at" BEFORE UPDATE ON "budgets" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "student_exits_set_updated_at" BEFORE UPDATE ON "student_exits" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "tc_requests_set_updated_at" BEFORE UPDATE ON "tc_requests" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "student_incidents_set_updated_at" BEFORE UPDATE ON "student_incidents" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "school_houses_set_updated_at" BEFORE UPDATE ON "school_houses" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "sold_forms_set_updated_at" BEFORE UPDATE ON "sold_forms" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
CREATE TRIGGER "cert_settings_set_updated_at" BEFORE UPDATE ON "cert_settings" FOR EACH ROW EXECUTE FUNCTION rooh_set_updated_at();
