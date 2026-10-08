import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { ConfirmBox, SubmitBtn, confirmSchema, parseForm, readFile } from "@/components/app/forms";
import { StudentFields, readProfile, studentSchema, toRecord } from "@/components/app/StudentForm";
import { getHR } from "@/lib/hr-store";
import { MIN_PASSWORD, guardians } from "@/lib/guardian-store";
import { CURRENT_SESSION, getStudents, nextStudentId, students, useStudents, type StudentRec } from "@/lib/student-store";

export const Route = createFileRoute("/staff/students/admit")({
  validateSearch: (s: Record<string, unknown>) => ({ form: typeof s['form'] === "string" ? s['form'].slice(0, 30) : undefined }),
  head: () => ({ meta: [{ title: "Student Admission — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: AdmitPage,
});

const schema = studentSchema.extend({ confirm: confirmSchema });
const CSV_COLS = ["firstName", "lastName", "className", "section", "gender", "dob", "fatherName", "fatherPhone", "motherName", "motherPhone", "address"] as const;

/** Minimal RFC-4180 CSV parser (quoted fields, escaped quotes, CRLF). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

function AdmitPage() {
  const { form: formNo } = Route.useSearch();
  const applicant = useStudents((s) => s.applicants.find((a) => a.formNo === formNo && a.status === "Eligible"));
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rejected, setRejected] = useState<string[]>([]);
  const [key, setKey] = useState(0);
  const [prefix, setPrefix] = useState("RIS");
  const newId = () => nextStudentId().replace(/^[A-Za-z0-9]+/, prefix || "RIS");

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = parseForm(schema, form);
    if (!d) return;
    const photo = readFile(form, "photo", ["image"]); if (photo === false) return;
    const profile = readProfile(form, d.hand); if (typeof profile === "string") return void toast.error(profile);
    const gpw = String(new FormData(form).get("guardianPassword") ?? "");
    if (gpw && gpw.length < MIN_PASSWORD) return void toast.error(`Guardian app password must be at least ${MIN_PASSWORD} characters`);
    const { confirm: _c, ...rest } = d;
    const err = students.admit(toRecord(rest, { photo, fromForm: applicant?.formNo, profile }));
    if (err) return void toast.error(err);
    toast.success(`${d.firstName} admitted as ${d.id}`);
    if (gpw) void guardians.setPassword(d.id, gpw, getHR().employees[0]?.id ?? "").then((e) => e ? toast.error(`App login not set: ${e}`) : toast.success("Guardian app login created"));
    if (applicant) navigate({ to: "/staff/students/list" }); else setKey((k) => k + 1);
  };

  const importCsv = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024 || !/\.csv$/i.test(file.name)) return void toast.error("Choose a .csv file under 2 MB");
    const rows = parseCsv(await file.text());
    const [head, ...body] = rows;
    const idx = CSV_COLS.map((c) => head?.findIndex((h) => h.trim().toLowerCase() === c.toLowerCase()) ?? -1);
    if (idx.some((i) => i < 0)) return void toast.error(`CSV header must include: ${CSV_COLS.join(", ")}`);
    const hr = getHR().branches[0], br = hr?.id ?? "", bl = hr?.buildings[0]?.id ?? "";
    const ok: StudentRec[] = [], bad: string[] = [];
    const used = new Set(getStudents().students.map((s) => s.id));
    let n = Number(nextStudentId().split("-").pop());
    const y = new Date().getFullYear();
    body.slice(0, 1000).forEach((r, line) => {
      let id = `RIS-${y}-${String(n).padStart(3, "0")}`;
      while (used.has(id)) id = `RIS-${y}-${String(++n).padStart(3, "0")}`;
      const raw = Object.fromEntries(CSV_COLS.map((c, i) => [c, r[idx[i]!] ?? ""]));
      const p = studentSchema.safeParse({ ...raw, id, campus: `${br}|${bl}`, session: CURRENT_SESSION, nationality: "Bangladeshi", religion: "Islam" });
      if (!p.success) { const i = p.error.issues[0]!; bad.push(`Row ${line + 2}: ${String(i.path[0])} ${i.message}`); return; }
      ok.push(toRecord(p.data)); used.add(id); n++;
    });
    if (ok.length) students.importStudents(ok);
    setRejected(bad);
    toast[ok.length ? "success" : "error"](`${ok.length} imported${bad.length ? `, ${bad.length} rejected` : ""}`);
  };

  const defaults = applicant
    ? { id: newId(), campus: `${applicant.branchId}|${applicant.buildingId}`, session: applicant.session, className: applicant.test?.approvedClass ?? applicant.classFor, firstName: applicant.firstName, lastName: applicant.lastName, dob: applicant.dob, gender: applicant.gender, nationality: applicant.nationality, religion: applicant.religion, birthCert: applicant.birthCert, fatherName: applicant.fatherName, fatherPhone: applicant.fatherPhone, motherName: applicant.motherName, motherPhone: applicant.motherPhone, address: applicant.address, ...(applicant.extra?.hand === "Left Hand" || applicant.extra?.hand === "Right Hand" ? { hand: applicant.extra.hand as "Left Hand" | "Right Hand" } : {}), profile: { placeOfBirth: applicant.placeOfBirth, passport: applicant.passport, currentSchool: applicant.currentSchool, previousSchools: applicant.previousSchools ?? (applicant.previousSchool ? [applicant.previousSchool] : []), extra: applicant.extra, specialNeeds: applicant.specialNeeds, medicalCondition: applicant.medicalCondition, siblingInSchool: applicant.siblingInSchool } }
    : { id: newId() };

  return (
    <StudentsPage
      title="Student Admission"
      subtitle={applicant ? `Admitting applicant ${applicant.formNo}` : "Add a new student, or import many from a CSV file."}
      action={<>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={importCsv} />
        <button onClick={() => fileRef.current?.click()} className="flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold text-primary"><Upload className="size-4" /> Import from CSV</button>
      </>}
    >
      {rejected.length > 0 && (
        <Card title="Rows not imported">
          <ul className="max-h-48 space-y-1 overflow-y-auto text-sm text-destructive">{rejected.map((r) => <li key={r}>{r}</li>)}</ul>
        </Card>
      )}
      <Card>
        <label className="mb-5 block max-w-xs space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">User ID Prefix</span>
          <input value={prefix} maxLength={8} onChange={(e) => setPrefix(e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase())} className="h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
          <span className="block text-[11px] text-muted-foreground">Student ID will start with this, e.g. {newId()}</span>
        </label>
        <form key={`${key}-${applicant?.formNo ?? ""}-${prefix}`} onSubmit={submit} className="space-y-5" noValidate>
          <StudentFields d={defaults} withPhoto />
          <label className="block space-y-1.5 text-sm font-medium text-primary">Guardian app password <span className="font-normal text-muted-foreground">(optional, min {MIN_PASSWORD})</span>
            <input name="guardianPassword" type="password" maxLength={64} autoComplete="new-password" className="h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
            <span className="block text-[11px] font-normal text-muted-foreground">Guardian signs in to the student app with the Student ID and this password. You can also set it later in Settings → Guardian App Logins.</span>
          </label>
          <ConfirmBox />
          <SubmitBtn>Save & Submit</SubmitBtn>
        </form>
        <p className="mt-4 text-xs text-muted-foreground">CSV columns: {CSV_COLS.join(", ")}. Dates as YYYY-MM-DD. Imported students go to the first branch and building and get IDs automatically.</p>
      </Card>
    </StudentsPage>
  );
}
