import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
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
import { outOnLoan, spr, useSpr } from "@/lib/spr-store";
import { getStudents } from "@/lib/student-store";
import { fmtDate, taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/academics/library-sell")({
  head: () => ({
    meta: [{ title: "Library Sell — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SellPage,
});
const schema = z.object({
  itemId: v.req(20),
  buyerId: v.req(30),
  qty: z.coerce.number().int().min(1, "must be at least 1").max(500),
  confirm: confirmSchema,
});

function SellPage() {
  const st = useSpr((s) => s);
  const [key, setKey] = useState(0);
  const sell = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (!getStudents().students.some((s) => s.id.toLowerCase() === d.buyerId.toLowerCase()))
      return void toast.error("Student ID not found");
    const err = spr.sell(d.itemId, d.buyerId.toUpperCase(), d.qty);
    if (err) return void toast.error(err);
    toast.success("Sold");
    setKey((k) => k + 1);
  };
  const title = (id: string) => st.items.find((i) => i.id === id)?.title ?? id;
  return (
    <AcademicsPage title="Library Sell" subtitle="Sell notebooks and books to students.">
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="New sale">
          <form key={key} onSubmit={sell} noValidate className="space-y-4">
            <SelectField
              label="Item"
              name="itemId"
              required
              options={st.items.map((i) => ({
                value: i.id,
                label: `${i.title} · ${taka(i.price)} · ${i.qty - outOnLoan(i.id, st)} left`,
              }))}
            />
            <Field label="Student ID" name="buyerId" required placeholder="RIS-2026-001" />
            <Field label="Quantity" name="qty" type="number" min={1} required defaultValue={1} />
            <ConfirmBox />
            <SubmitBtn>Sell</SubmitBtn>
          </form>
        </Card>
        <Card
          title={`Sales (${st.sales.length})`}
          className="lg:col-span-2"
          action={
            <b className="text-primary">{taka(st.sales.reduce((a, s) => a + s.amount, 0))}</b>
          }
        >
          <DataTable
            rowKey={(s) => s.id}
            rows={st.sales}
            empty="No sales yet"
            cols={[
              { label: "Sale ID", cell: (s) => s.id },
              {
                label: "Item",
                cell: (s) => <b className="text-primary">{title(s.itemId)}</b>,
                primary: true,
              },
              { label: "Student", cell: (s) => s.buyerId },
              { label: "Qty", cell: (s) => s.qty },
              { label: "Amount", cell: (s) => taka(s.amount) },
              { label: "Date", cell: (s) => fmtDate(s.date) },
            ]}
          />
        </Card>
      </div>
    </AcademicsPage>
  );
}
