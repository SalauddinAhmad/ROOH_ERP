import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  CampusSelect,
  ConfirmBox,
  DataTable,
  Field,
  FilterSelect,
  FormGrid,
  SearchBar,
  SelectField,
  SubmitBtn,
  campusSchema,
  confirmSchema,
  matches,
  parseForm,
  splitCampus,
  v,
} from "@/components/app/forms";
import {
  CLASSES,
  CURRENT_SESSION,
  GENDERS,
  PAYMENT_MODES,
  SESSIONS,
  ageOf,
  fullName,
  students,
  useStudents,
} from "@/lib/student-store";
import { fmtDate, taka } from "@/lib/portal-data";
import { amountInWords, printPad } from "@/lib/print-pad";
import type { SoldForm } from "@/lib/student-store";

function printReceipt(f: SoldForm) {
  const rows = [
    ["Receipt / Form No", f.formNo],
    ["Session", f.session],
    ["Date", fmtDate(f.soldDate)],
    ["Student", fullName(f)],
    ["Apply for", f.classFor],
    ["Guardian contact", f.fatherPhone],
    ["Payment mode", f.paymentMode],
    ["Amount", taka(f.price)],
    ["In words", amountInWords(f.price)],
  ];
  printPad({
    title: "Admission Form Money Receipt",
    subtitle: "Office copy and Guardian copy",
    tables: [
      [["OFFICE COPY", ""], ...rows],
      [["GUARDIAN COPY", ""], ...rows],
    ],
    signatures: ["Received By", "Accounts", "Guardian"],
  });
}

export const Route = createFileRoute("/staff/students/sold-form")({
  head: () => ({
    meta: [{ title: "Sold Form — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SoldFormPage,
});

const schema = z.object({
  session: v.oneOf(SESSIONS),
  campus: campusSchema,
  formNo: v.req(30),
  classFor: v.oneOf(CLASSES),
  firstName: v.req(),
  lastName: v.req(),
  gender: v.oneOf(GENDERS),
  dob: v.date(),
  fatherPhone: v.phone(),
  motherPhone: v.phone(),
  soldDate: v.date(),
  price: v.money(),
  paymentMode: v.oneOf(PAYMENT_MODES),
  confirm: confirmSchema,
});

function SoldFormPage() {
  const forms = useStudents((s) => s.soldForms);
  const [q, setQ] = useState("");
  const [session, setSession] = useState("");
  const [key, setKey] = useState(0);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const { campus, confirm: _c, ...rest } = d;
    const err = students.addSoldForm({ ...rest, ...splitCampus(campus) });
    if (err) return void toast.error(err);
    toast.success(`Form ${d.formNo} recorded — use Print in the list for the receipt`);
    setKey((k) => k + 1);
  };
  const rows = forms.filter(
    (f) =>
      (!session || f.session === session) &&
      matches(q, f.formNo, fullName(f), f.classFor, f.fatherPhone),
  );

  return (
    <StudentsPage
      title="Sold Form"
      subtitle="Record every admission form sold, then track it through the admission process."
    >
      <Card title="Sell a form">
        <form key={key} onSubmit={submit} className="space-y-4" noValidate>
          <FormGrid>
            <SelectField
              label="Session"
              name="session"
              required
              options={SESSIONS}
              defaultValue={CURRENT_SESSION}
            />
            <CampusSelect />
            <Field label="Form Number" name="formNo" required placeholder="F-2026-004" />
            <SelectField label="Apply For" name="classFor" required options={CLASSES} />
            <Field label="Student First Name" name="firstName" required />
            <Field label="Student Last Name" name="lastName" required />
            <SelectField label="Gender" name="gender" required options={GENDERS} />
            <Field label="Date of Birth" name="dob" type="date" required />
            <Field label="Father Contact" name="fatherPhone" type="tel" required />
            <Field label="Mother Contact" name="motherPhone" type="tel" required />
            <Field
              label="Sold Date"
              name="soldDate"
              type="date"
              required
              defaultValue={new Date().toISOString().slice(0, 10)}
            />
            <Field
              label="Form Price (৳)"
              name="price"
              type="number"
              min={0}
              required
              defaultValue="1000"
            />
            <SelectField
              label="Payment Mode"
              name="paymentMode"
              required
              options={PAYMENT_MODES}
              defaultValue="Cash"
            />
          </FormGrid>
          <ConfirmBox />
          <SubmitBtn>Submit</SubmitBtn>
        </form>
      </Card>
      <Card title={`Sold forms (${rows.length})`}>
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ} placeholder="Search form…">
            <FilterSelect
              value={session}
              onChange={setSession}
              options={SESSIONS}
              placeholder="All sessions"
            />
          </SearchBar>
        </div>
        <DataTable
          rowKey={(r) => r.formNo}
          rows={rows}
          cols={[
            { label: "Form ID", cell: (r) => r.formNo },
            { label: "Student Name", cell: (r) => fullName(r), primary: true },
            { label: "Class", cell: (r) => r.classFor },
            { label: "Age", cell: (r) => ageOf(r.dob) },
            { label: "Gender", cell: (r) => r.gender },
            { label: "Father contact", cell: (r) => r.fatherPhone },
            { label: "Sold date", cell: (r) => fmtDate(r.soldDate) },
            { label: "Price", cell: (r) => taka(r.price) },
            {
              label: "Receipt",
              cell: (r) => (
                <button
                  type="button"
                  className="rounded-full border px-3 py-1 text-xs font-semibold"
                  onClick={() => printReceipt(r)}
                >
                  Print
                </button>
              ),
            },
          ]}
        />
      </Card>
    </StudentsPage>
  );
}
