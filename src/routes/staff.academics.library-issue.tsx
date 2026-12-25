import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import {
  ConfirmBox,
  DataTable,
  Field,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { today } from "@/lib/academic-store";
import { getHR } from "@/lib/hr-store";
import { getStudents } from "@/lib/student-store";
import { outOnLoan, spr, useSpr } from "@/lib/spr-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/academics/library-issue")({
  head: () => ({
    meta: [{ title: "Item Issue — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: IssuePage,
});
const schema = z.object({
  personId: v.req(30),
  itemId: v.req(20),
  qty: z.coerce.number().int().min(1, "must be at least 1").max(20, "must be 20 or less"),
  issueDate: v.date(),
  dueDate: v.date(),
  confirm: confirmSchema,
});
const inAfter = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

function IssuePage() {
  const st = useSpr((s) => s);
  const [kind, setKind] = useState<"Student" | "Teacher">("Student"),
    [key, setKey] = useState(0);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const pid = d.personId.toUpperCase();
    const known =
      kind === "Student"
        ? getStudents().students.some((s) => s.id === pid)
        : getHR().employees.some((x) => x.id === pid);
    if (!known) return void toast.error(`${kind} ID not found`);
    const err = spr.issue({ ...d, personId: pid, kind });
    if (err) return void toast.error(err);
    toast.success("Item issued");
    setKey((k) => k + 1);
  };
  const title = (id: string) => st.items.find((i) => i.id === id)?.title ?? id;
  const open = st.issues.filter((i) => !i.returnedOn);
  return (
    <AcademicsPage title="Item Issue" subtitle="Lend books and items to students or teachers.">
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Issue item">
          <form key={key} onSubmit={save} noValidate className="space-y-4">
            <div
              className="flex gap-1 rounded-2xl bg-muted p-1"
              role="radiogroup"
              aria-label="Borrower type"
            >
              {(["Student", "Teacher"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => setKind(k)}
                  className={`h-10 flex-1 rounded-xl text-sm font-semibold ${kind === k ? "bg-card text-primary shadow-soft" : "text-muted-foreground"}`}
                >
                  {k}
                </button>
              ))}
            </div>
            <Field
              label={`${kind} ID`}
              name="personId"
              required
              placeholder={kind === "Student" ? "RIS-2026-001" : "EMP-001"}
            />
            <SelectField
              label="Item"
              name="itemId"
              required
              options={st.items.map((i) => ({
                value: i.id,
                label: `${i.id} · ${i.title} (${i.qty - outOnLoan(i.id, st)} free)`,
              }))}
            />
            <Field
              label="Issued Quantity"
              name="qty"
              type="number"
              min={1}
              max={20}
              required
              defaultValue={1}
            />
            <Field
              label="Issue Date"
              name="issueDate"
              type="date"
              required
              defaultValue={today()}
            />
            <Field
              label="Return Date"
              name="dueDate"
              type="date"
              required
              defaultValue={inAfter(14)}
            />
            <ConfirmBox />
            <SubmitBtn>Submit</SubmitBtn>
          </form>
        </Card>
        <Card title={`On loan (${open.length})`} className="lg:col-span-2">
          <DataTable
            rowKey={(i) => i.id}
            rows={open}
            empty="Nothing on loan"
            cols={[
              { label: "Issue ID", cell: (i) => i.id },
              {
                label: "Item",
                cell: (i) => <b className="text-primary">{title(i.itemId)}</b>,
                primary: true,
              },
              { label: "Borrower", cell: (i) => `${i.personId} (${i.kind})` },
              { label: "Qty", cell: (i) => i.qty },
              { label: "Issue Date", cell: (i) => fmtDate(i.issueDate) },
              {
                label: "Return Date",
                cell: (i) => (
                  <Pill tone={i.dueDate < today() ? "danger" : "neutral"}>
                    {fmtDate(i.dueDate)}
                  </Pill>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </AcademicsPage>
  );
}
