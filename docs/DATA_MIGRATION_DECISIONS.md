# Data migration decisions (owner, 28 Dec 2026)

This file records the owner's decisions for moving browser data into the database. It is the reference for Phase 0 of the migration plan. Where a decision and the code disagree, the code wins and the mismatch goes into `docs/KNOWN_ISSUES.md`.

## Decision 1: Reconciliation sign-off

**Decision:** Yes, a named person signs off every reconciliation. Nothing is switched to the server without that sign-off.

**Practice:** Sign-off is done by someone who does not enter or approve the data they check (segregation of duties). This is the same maker ≠ checker rule that CLAUDE.md §6 applies to money.

- Staff and academic data: signed by the HR / Admin head.
- Fee, finance, canteen and payroll data: signed by the Accountant, and by the Principal or Chairman as the second signer. The collector or maker cannot sign their own reconciliation.
- Each sign-off records: who, when, the module, the browser count and the server count, the money totals, the checksum of the export file, and any conflicts left open.
- A sign-off cannot be edited afterward. A correction is a new sign-off.

**Owner to name:** the person(s) for each role above. Until named, no module is switched.

## Decision 2: Historical records are kept

**Decision:** Historical records are required. Old records must be findable after 5 and 10 years.

**Practice:**

- Import keeps every record with its original ID, date and key. Nothing is merged away or overwritten.
- Each record keeps its origin: which device and browser it came from, the export file it came in, and the time of import. This is the audit trail.
- Records are indexed by Student ID, Employee ID, receipt number, invoice number, academic year and module, so a search for an old record returns in seconds.
- Export files are kept as an archive, with their SHA-256 checksums, in a fixed folder with a register (file name, date, module, checksum). The archive is never edited.
- Retention period: keep all school records permanently unless the school's legal or audit requirement says otherwise. **Owner to confirm** the retention rule with the accountant or auditor.

## Decision 3: Export runs on the school's computers

**Decision:** The export runs on the school's own computers, not on an external service.

**Practice:**

- Browser data lives per browser on each computer. So the export is run from the browser that holds the data, by a staff user with the right permission (`staff.manage`).
- The export tool writes a file with a SHA-256 checksum and a row count per module. It does not clear `localStorage`.
- Each export is logged on the server (who, which computer, which module, checksum). The import checks the checksum before it reads the file.
- If the same data is in more than one browser, the import compares them and lists the differences in the conflict report. Nothing is chosen silently.
- Export files stay on the school's own storage, never on a third-party service.

## Open items from the owner

- Name the person for each sign-off role in Decision 1.
- Confirm the retention rule in Decision 2.
- Confirm which computers hold school data today, so every browser is covered by an export.
