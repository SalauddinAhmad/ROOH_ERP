import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { FileChip, readDataUrl, safeDataUrl } from "@/components/app/front-ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  ConfirmBox,
  DataTable,
  Field,
  FileField,
  FormGrid,
  SearchBar,
  SelectField,
  SubmitBtn,
  TextArea,
  confirmSchema,
  inputCls,
  matches,
  parseForm,
  readFile,
  v,
} from "@/components/app/forms";
import {
  CLASSES,
  ageOf,
  fullName,
  getStudents,
  saveApplicantOnServer,
  statusTone,
  testTotal,
  useStudents,
} from "@/lib/student-store";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/students/admission-test")({
  head: () => ({
    meta: [{ title: "Admission Test — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: TestPage,
});

const schema = z.object({
  formNo: v.req(30),
  date: v.date(),
  approvedClass: v.oneOf(CLASSES),
  decision: z.enum(["Eligible", "Not Eligible"], {
    errorMap: () => ({ message: "must be selected" }),
  }),
  coordComment: v.opt(1000),
  arabicComment: v.opt(1000),
  supervisorComment: v.opt(1000),
  confirm: confirmSchema,
});
const subjectSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    obtained: z.number().min(0),
    total: z.number().positive(),
  })
  .refine((s) => s.obtained <= s.total);
type Row = { name: string; obtained: string; total: string };

function TestPage() {
  const applicants = useStudents((s) => s.applicants);
  const testable = applicants.filter((a) => a.status !== "Admitted");
  const [formNo, setFormNo] = useState("");
  const [rows, setRows] = useState<Row[]>([
    { name: "English", obtained: "", total: "20" },
    { name: "Maths", obtained: "", total: "20" },
    { name: "Arabic", obtained: "", total: "20" },
  ]);
  const [q, setQ] = useState("");
  const sel = applicants.find((a) => a.formNo === formNo);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = parseForm(schema, form);
    if (!d) return;
    const subjects = rows.map((r) => ({
      name: r.name,
      obtained: Number(r.obtained),
      total: Number(r.total),
    }));
    if (!subjects.length || subjects.some((s) => !subjectSchema.safeParse(s).success))
      return void toast.error(
        "Check the subject marks — each needs a name, and obtained marks cannot exceed total",
      );
    const img = readFile(form, "sheetImg", ["image"]);
    if (img === false) return;
    const pdf = readFile(form, "sheetPdf", ["pdf"]);
    if (pdf === false) return;
    // Image and PDF are kept as two separate attachments (old ERP had both controls).
    const attach = async (meta: typeof img, name: string) => {
      if (!meta) return undefined;
      const input = form.elements.namedItem(name);
      const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
      const dataUrl = file ? await readDataUrl(file) : undefined;
      return { ...meta, dataUrl: safeDataUrl(dataUrl) ? dataUrl : undefined };
    };
    const sheet = (await attach(img, "sheetImg")) ?? sel?.test?.sheet;
    const sheetPdf = (await attach(pdf, "sheetPdf")) ?? sel?.test?.sheetPdf;
    const test = {
      date: d.date,
      subjects,
      sheet,
      sheetPdf,
      approvedClass: d.approvedClass,
      coordComment: d.coordComment,
      arabicComment: d.arabicComment,
      supervisorComment: d.supervisorComment,
    };
    const cur = getStudents().applicants.find((a) => a.formNo === d.formNo);
    if (!cur) return void toast.error("Application not found");
    const eligible = d.decision === "Eligible";
    const err = await saveApplicantOnServer(
      { ...cur, test, status: eligible ? "Eligible" : "Not Eligible" },
      "update",
    );
    if (err) return void toast.error(err);
    toast.success(`Result saved — ${d.decision}`);
    setFormNo("");
  };
  const list = applicants.filter((a) => a.test && matches(q, a.formNo, fullName(a)));
  const setRow = (i: number, k: keyof Row, val: string) =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: val } : x)));

  return (
    <StudentsPage
      title="Admission Test"
      subtitle="Enter test marks and comments, then decide eligibility."
    >
      <Card title="Test result">
        <form key={formNo || "none"} onSubmit={submit} className="space-y-5" noValidate>
          <FormGrid>
            <SelectField
              label="Applicant"
              name="formNo"
              required
              defaultValue={formNo}
              onChange={setFormNo}
              options={testable.map((a) => ({
                value: a.formNo,
                label: `${a.formNo} · ${fullName(a)}`,
              }))}
              placeholder="Select applicant"
            />
            <Field
              label="Test Date"
              name="date"
              type="date"
              required
              defaultValue={sel?.test?.date ?? today()}
            />
            <Field
              label="Applying Class · Age"
              name="_info"
              readOnly
              value={sel ? `${sel.classFor} · ${ageOf(sel.dob)} yrs` : ""}
            />
          </FormGrid>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">Subjects & marks</p>
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_5rem_5rem_auto] gap-2">
                <input
                  className={inputCls}
                  value={r.name}
                  maxLength={40}
                  onChange={(e) => setRow(i, "name", e.target.value)}
                  placeholder="Subject"
                  aria-label="Subject"
                />
                <input
                  className={inputCls}
                  value={r.obtained}
                  type="number"
                  min={0}
                  onChange={(e) => setRow(i, "obtained", e.target.value)}
                  placeholder="Got"
                  aria-label="Obtained"
                />
                <input
                  className={inputCls}
                  value={r.total}
                  type="number"
                  min={1}
                  onChange={(e) => setRow(i, "total", e.target.value)}
                  placeholder="Of"
                  aria-label="Total"
                />
                <button
                  type="button"
                  onClick={() => setRows((x) => x.filter((_, j) => j !== i))}
                  className="grid size-11 place-items-center rounded-xl text-muted-foreground hover:bg-muted"
                  aria-label="Remove subject"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setRows((x) => [...x, { name: "", obtained: "", total: "20" }])}
              className="flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold text-primary"
            >
              <Plus className="size-4" /> Add
            </button>
          </div>
          <FormGrid>
            <FileField
              label="Test Sheet (JPG, PNG)"
              name="sheetImg"
              accept="image/jpeg,image/png"
            />
            <FileField label="Test Sheet (PDF)" name="sheetPdf" accept="application/pdf" />
            <SelectField
              label="Approved Class"
              name="approvedClass"
              required
              options={CLASSES}
              defaultValue={sel?.classFor}
            />
          </FormGrid>
          <div className="grid gap-4 lg:grid-cols-3">
            <TextArea label="Academic Coordinator's Comment (General)" name="coordComment" />
            <TextArea label="Academic Coordinator's Comment (Arabic)" name="arabicComment" />
            <TextArea label="Academic Supervisor's Comment" name="supervisorComment" />
          </div>
          <SelectField
            label="Decision"
            name="decision"
            required
            options={["Eligible", "Not Eligible"]}
            className="sm:max-w-xs"
          />
          <ConfirmBox />
          <SubmitBtn>Save & Submit</SubmitBtn>
        </form>
      </Card>
      <Card title="Tested applicants">
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ} />
        </div>
        <DataTable
          rowKey={(r) => r.formNo}
          rows={list}
          cols={[
            { label: "Form No", cell: (r) => r.formNo },
            { label: "Student Name", cell: (r) => fullName(r), primary: true },
            { label: "Class", cell: (r) => r.test?.approvedClass ?? r.classFor },
            { label: "Gender", cell: (r) => r.gender },
            { label: "Session", cell: (r) => r.session },
            {
              label: "Obtain Marks",
              cell: (r) => {
                const t = testTotal(r.test);
                return t ? `${t.got}/${t.of}` : "—";
              },
            },
            {
              label: "Comments",
              cell: (r) => (
                <span className="line-clamp-1 max-w-48">
                  {r.test?.supervisorComment || r.test?.coordComment || "—"}
                </span>
              ),
            },
            {
              label: "Test Sheet",
              cell: (r) =>
                r.test?.sheet || r.test?.sheetPdf ? (
                  <div className="flex flex-wrap gap-1">
                    {r.test.sheet && <FileChip f={r.test.sheet} />}
                    {r.test.sheetPdf && <FileChip f={r.test.sheetPdf} />}
                  </div>
                ) : (
                  "—"
                ),
            },
            { label: "Status", cell: (r) => <Pill tone={statusTone(r.status)}>{r.status}</Pill> },
          ]}
        />
      </Card>
    </StudentsPage>
  );
}
