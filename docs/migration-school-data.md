# School-supplied legacy data: collection and cutover

Status: preparation only. No real records have been transferred. The current application uses browser-local demo stores; the school VPS database and authenticated API must be implemented and verified before live import.

The school supplies its own records. An export from the school's authorized old-ERP account is acceptable; old-vendor cooperation is not a prerequisite. Where exports are unavailable, school office Excel files and original registers may be used, with missing history explicitly documented rather than invented.

## Files the office should collect

Prefer Excel or UTF-8 CSV, with a header row and one record per row. Include every available session, campus and page of each report, not just the currently displayed class. Keep IDs as text to preserve leading zeros. Never include passwords, secret keys or session tokens.

| Domain | Required information |
| --- | --- |
| Students | Original Student ID, name, session, class, section, roll, admission date, active/left status, guardian name/contact and available personal details. Supply photos/files separately with an ID-to-file mapping. |
| Staff | Original Employee ID, name, designation, department, employment dates, active/left status and contact details. Job titles do not automatically grant new-system permissions. |
| Fees | Fee demands by Student ID, period, head and amount; payments with receipt number, date, amount, payment method and known approval state; discounts/waivers, refunds and advances as separate records; the dated outstanding-balance report. Do not supply only a total-paid column. |
| Attendance | Student or Employee ID, date, session/class where recorded, present/absent/late/leave status and available in/out times. Keep student and staff attendance separate. |
| Results | Student ID, session, exam/term, class, subject, achieved marks, maximum marks, absence status and original grade; supply the grading/pass rules and published report cards where available. |

Also collect class/section, subject, session and fee-head lists used by these files. Collect staff payroll records separately if the school also wants historical salary balances migrated; staff identity alone does not recreate payroll history.

## Safe processing

1. Preserve an untouched, access-controlled copy of supplied files; record source, coverage dates, file checksums and row counts. Sensitive records must not be committed to the repository or served as app assets.
2. Inspect the actual files before defining mappings. Keep original IDs and receipt numbers; report duplicate IDs, unmatched references and missing fields for school review. Never silently merge unrelated people or treat an absent mark as zero.
3. Establish the school's central storage, server-enforced authentication/permissions, backup and tested restoration. Browser-local demo imports are not a production migration.
4. Trial-import into a protected staging copy, with import provenance and rerun protection. Compare record counts by session/class and verify historical links for each requested domain.
5. Reconcile fee demands, approved receipts, discounts, refunds, advances and balances against school reports. Obtain school confirmation of ambiguous approval states; do not auto-approve legacy payments or double-count opening balances and imported history.
6. Verify actual migrated records through the new UI, including student history, staff access, fees, attendance and results, using permitted accounts. Confirm persistence from another browser/device.
7. Agree a cutover time and pause old-system entry only then; capture remaining changes, repeat reconciliation and obtain school sign-off. Retain old records read-only and keep a tested rollback path. Do not shut down the old ERP before these checks pass.

## Current blockers

- No actual school student/staff/fee/attendance/result files supplied yet.
- No verified production central database/API access in this workspace; the live VPS state remains unverified.
- No reconciled trial import, restore drill or school cutover approval yet.