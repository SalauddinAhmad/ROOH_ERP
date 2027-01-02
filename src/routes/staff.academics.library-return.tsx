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
import { spr, useSpr } from "@/lib/spr-client";
import { MAX_FINE_PER_DAY, lateFine } from "@/lib/spr-rules";
import { useEmployeeCtx } from "@/components/app/context";
import { fmtDate, taka } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/library-return")({
  head: () => ({
    meta: [{ title: "Item Return — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ReturnPage,
});
const schema = z.object({
  issueId: v.req(20),
  returnedOn: v.date(),
  fine: z.coerce.number().int().min(0, "can’t be negative").max(100000),
  confirm: confirmSchema,
});
const rateSchema = z.object({
  rate: z.coerce.number().int().min(0, "can’t be negative").max(MAX_FINE_PER_DAY),
});

function ReturnPage() {
  const st = useSpr((s) => s);
  const isSuperAdmin = useEmployeeCtx().role === "super_admin";
  const [issueId, setIssueId] = useState(""),
    [key, setKey] = useState(0);
  const open = st.issues.filter((i) => !i.returnedOn);
  const sel = open.find((i) => i.id === issueId);
  const title = (id: string) => st.items.find((i) => i.id === id)?.title ?? id;
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = await spr.returnIssue(d.issueId, d.returnedOn, d.fine);
    if (err) return void toast.error(err);
    toast.success(d.fine ? `Returned — fine ${taka(d.fine)}` : "Returned");
    setIssueId("");
    setKey((k) => k + 1);
  };
  const saveRate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(rateSchema, e.currentTarget);
    if (!d) return;
    const err = await spr.setFinePerDay(d.rate);
    if (err) return void toast.error(err);
    toast.success(`Late fine set to ${taka(d.rate)} per day`);
  };
  const done = st.issues.filter((i) => i.returnedOn);
  return (
    <AcademicsPage
      title="Item Return"
      subtitle={`Take back lent items. Late fine is suggested at ${taka(st.finePerDay)} per day.`}
    >
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card title="Return item">
            <form key={key} onSubmit={save} noValidate className="space-y-4">
              <SelectField
                label="Issue"
                name="issueId"
                required
                options={open.map((i) => ({
                  value: i.id,
                  label: `${i.id} · ${title(i.itemId)} · ${i.personId}`,
                }))}
                onChange={setIssueId}
              />
              {sel && (
                <p className="rounded-xl bg-muted px-3 py-2 text-sm">
                  Due {fmtDate(sel.dueDate)} · {sel.qty} item(s)
                </p>
              )}
              <Field
                label="Return Date"
                name="returnedOn"
                type="date"
                required
                defaultValue={today()}
              />
              <Field
                key={`${issueId}-${st.finePerDay}`}
                label="Fine (৳)"
                name="fine"
                type="number"
                min={0}
                required
                defaultValue={sel ? lateFine(sel.dueDate, today(), st.finePerDay) : 0}
              />
              <ConfirmBox />
              <SubmitBtn>Submit</SubmitBtn>
            </form>
          </Card>
          {isSuperAdmin && (
            <Card title="Late fine rate">
              <form key={st.finePerDay} onSubmit={saveRate} noValidate className="space-y-4">
                <Field
                  label="Fine per day (৳)"
                  name="rate"
                  type="number"
                  min={0}
                  required
                  defaultValue={st.finePerDay}
                />
                <SubmitBtn>Save rate</SubmitBtn>
              </form>
            </Card>
          )}
        </div>
        <Card title={`Returned (${done.length})`} className="lg:col-span-2">
          <DataTable
            rowKey={(i) => i.id}
            rows={done}
            empty="No returns yet"
            cols={[
              { label: "Issue ID", cell: (i) => i.id },
              {
                label: "Title",
                cell: (i) => <b className="text-primary">{title(i.itemId)}</b>,
                primary: true,
              },
              { label: "Borrower", cell: (i) => i.personId },
              { label: "Qty", cell: (i) => i.qty },
              { label: "Issue Date", cell: (i) => fmtDate(i.issueDate) },
              { label: "Need To Return", cell: (i) => fmtDate(i.dueDate) },
              { label: "Return Date", cell: (i) => fmtDate(i.returnedOn) },
              {
                label: "Fine",
                cell: (i) => <Pill tone={i.fine ? "danger" : "success"}>{taka(i.fine)}</Pill>,
              },
            ]}
          />
        </Card>
      </div>
    </AcademicsPage>
  );
}
