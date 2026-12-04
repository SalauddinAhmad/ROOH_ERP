# Print and documents

Principle (old-ERP parity): paper is a prepared school pad, never a screenshot of the screen. Code: `lib/print-pad.ts`, `PrintLetterhead.tsx`, `IdCard.tsx`, print CSS in `styles.css`.

## Letterhead
Left: official logo (45×18 mm box). Right, right-aligned behind a thin rule: phone (10pt teal), website (9pt), divider, address (8pt). Bottom border 1.3 mm teal. Font "ROOH Poppins". A4.

## APIs
- `printPad({title, subtitle?, tables: string[][][], signatures?, printedBy?})` — hidden iframe, loads app CSS and font, then prints. First row of each table is the header.
- `downloadPadPdf(doc, filename?)` — jsPDF + autotable, embeds Poppins, reads `--pad-*` tokens; body in Times; footer "ROOH International School · Printed <date> by <name>" and "Page x of y"; file `<Title> - <date>.pdf`.
- `amountInWords(n)` — crore/lakh/thousand, "… Taka Only".
- `SCHOOL` — single place for name, address, phone, web, logo.
- Printed body: Times New Roman, title uppercase centered 16px, tables 10.5px with `#444` borders and `#eee` header.

## Page-level printing
- `AppShell` injects `PrintLetterhead` into every page when printing. Pages with their own design add `data-no-pad`.
- Global print CSS hides `aside, nav, header, toasts`; use `print:hidden` for controls; `.print-card`, `.print-sheet` (page break), `.report-card`, `.id-card-grid` (3 × 54 mm, 9 per page).
- Page `@page` A4.

## Documents that exist (keep layout)
| Document | Rules |
|---|---|
| Money receipt | Student Copy + Office Copy with "✂ cut here"; logo, address, receipt no., info grid, line table, total, amount in words, status pill, signatures "Received by", "Accounts"; PDF adds "Guardian" |
| Admission form sale receipt | office + guardian copy, amount in words |
| Expense / Income / Purchase / Petty cash vouchers | 4 signatures |
| Admit cards, payslips | school pad, signatures, amount in words |
| TC, program, experience, NOC certificates, HR letters | school pad; certificate text and signatures from certificate settings |
| Report card | `ReportCard` in `exams-ui` |
| Student / Employee ID card | CR80 portrait 54×86 mm front + back; teal top with white logo and orange badge word; round photo/initials; mono orange ID; web strip; back with terms, validity "31 Dec <session end year>", teal contact block |
| Gate pass | teal header, orange "GATE PASS", "The bearer of this card will receive the student.", guardian and principal signatures |

## Table exports
Print, PDF, Excel (.xls HTML), CSV (UTF-8 BOM), Copy — all from `PageTools` through `PageHeader`. Formula injection is neutralised. Do not add a second export toolbar.

Not built yet: 80/58 mm thermal canteen receipt.
