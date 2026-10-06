# Next step: build the sections one at a time

We build each section in full, using the details recorded from the old ERP (fields, buttons, table columns for every page). Only one section is done per step, so each step can be checked before moving on.

## Order

1. Admissions & Students (this step)
2. Fees (collection, receipts, dues, discounts; connects to the guardian fee popup and lock)
3. Academics
4. Exams & Results
5. HR & Payroll (fills in the remaining HR pages)
6. Finance & Accounts
7. Front Office
8. Store & Operations
9. Settings (the remaining pages)

## Step 1: Admissions & Students (17 pages)

**Admission Process** (in the same order as the old flow: form sold, application, test, eligible list)
- Sold Form: record a sold form (session, form number, class applied for, student name, gender, date of birth, parents' phone numbers, date sold, price, payment mode) and a searchable list of sold forms.
- Admission Form: the full application. A sold form number fills in the basics automatically. Also covers personal details, birth certificate or passport, photo, current and previous school, languages, and the yes/no questions.
- Applicant List: filter by session, class and eligibility. Includes an admit card view you can print.
- Admission Test: marks for each subject, the test sheet file, the class approved for, the three comments (Academic Coordinator general, Academic Coordinator Arabic, Academic Supervisor), and an Eligible / Not eligible decision.
- Eligible Student: the list of eligible applicants, with an "Admit" button that sends the applicant to Student Admission.

**Student Information**
- Student Details: the main student list, filtered by class and section, with search, a profile view and editing.
- Student Admission: a new student form that receives a student ID automatically. Also covers branch and building, session, class and section, house, and left- or right-handed. Includes "Import from CSV".
- Admission Pending: students accepted but not yet admitted.
- Student House: add houses and approve them.
- Sibling List: siblings grouped by matching father's phone number.
- Student Exit (TC): exit date, reason, feedback and status. A student who leaves moves to Alumni.
- Alumni Student: a searchable list of former students.
- Incident Report: date, student, description and an attachment.

**Certifications**
- ID Card Generate: print ID cards for a whole class.
- TC Application: request a transfer certificate and approve it.
- Program Certificate: print a certificate.
- Certificate Customize: set the title, wording and signature names.

**Throughout the section**
- Every record belongs to a branch and building, so multiple branches work from day one.
- Pages that send something for approval ask "Are you sure?" first, as the old ERP did.
- Phone-friendly lists and full-width orange main buttons, following the design guide.
- On the Admissions & Students page, each finished page changes from "Coming next" to a link you can open.
- Only users with the "Admissions & student records" permission can see or use the section.

## Technical details
- New `src/lib/student-store.ts` (same browser-local pattern as `hr-store`, with a stable whole-state subscription). It holds sold forms, applicants, tests, students, houses, exits, incidents, TC requests and certificate settings, seeded from the existing demo students.
- Pages are stored in `src/routes/staff.students.*.tsx`. Each page uses `RequirePerm perm="module.students"` and the blocks from `ui.tsx`. Each page's `built` link is set in `modules.ts`.
- All form input is validated with zod, with length limits and trimmed values. File uploads keep only the file name and size and check type and size (images and PDFs, 5 MB or less), because nothing is uploaded until the school's server exists.
- Print views use a print-only style sheet. CSV import parses the file in the browser, checks each row and lists the rows it rejects.
- Each step ends with a typecheck and a browser test on phone and desktop.
