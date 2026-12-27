import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { FeesPage } from "@/components/app/fees-ui";
import {
  ConfirmBox,
  DataTable,
  Field,
  FormGrid,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { fees, priceApprovalCheck, useFees, type Facility } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";
import { useEmployee } from "@/lib/session";

export const Route = createFileRoute("/staff/fees/facilities")({
  head: () => ({
    meta: [{ title: "Extra Facilities Info — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: FacilitiesPage,
});
const schema = z.object({
  name: v.req(60),
  amount: v.money(),
  recurring: z.enum(["Yes", "No"], { errorMap: () => ({ message: "must be selected" }) }),
  status: z.enum(["Active", "Inactive"], { errorMap: () => ({ message: "must be selected" }) }),
  confirm: confirmSchema,
});

function FacilitiesPage() {
  const me = useEmployee();
  const rows = useFees((s) => s.facilities);
  const members = useFees((s) => s.members);
  const [edit, setEdit] = useState<Facility | null>(null),
    [key, setKey] = useState(0);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (d.amount <= 0) return void toast.error("Amount must be more than 0");
    const err = fees.saveFacility(
      {
        id: edit?.id,
        name: d.name,
        amount: Math.round(d.amount),
        recurring: d.recurring === "Yes",
        active: d.status === "Active",
      },
      me?.id ?? "",
    );
    if (err) return void toast.error(err);
    const sameAmount = edit?.amount === Math.round(d.amount);
    toast.success(
      sameAmount ? "Facility updated" : "Facility saved — the amount waits for approval",
    );
    setEdit(null);
    setKey((k) => k + 1);
  };
  return (
    <FeesPage
      title="Extra Facilities Info"
      subtitle="Optional paid activities such as Karate, Nasheed or hostel."
    >
      <Card title={edit ? `Edit ${edit.name}` : "Add facility"}>
        <form key={`${key}-${edit?.id ?? ""}`} onSubmit={submit} className="space-y-4" noValidate>
          <FormGrid>
            <Field label="Facility Name" name="name" required defaultValue={edit?.name} />
            <Field
              label="Amount (৳)"
              name="amount"
              type="number"
              required
              min={1}
              defaultValue={edit?.amount}
            />
            <SelectField
              label="Recurring"
              name="recurring"
              required
              options={["Yes", "No"]}
              defaultValue={edit ? (edit.recurring ? "Yes" : "No") : "Yes"}
            />
            <SelectField
              label="Status"
              name="status"
              required
              options={["Active", "Inactive"]}
              defaultValue={edit ? (edit.active ? "Active" : "Inactive") : "Active"}
            />
          </FormGrid>
          <ConfirmBox />
          <div className="flex gap-2">
            <SubmitBtn>{edit ? "Save" : "Add"}</SubmitBtn>
            {edit && <GhostBtn onClick={() => setEdit(null)}>Cancel</GhostBtn>}
          </div>
        </form>
      </Card>
      <Card title={`Facilities (${rows.length})`}>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
          cols={[
            { label: "ID", cell: (r) => r.id },
            { label: "Facility", cell: (r) => r.name, primary: true },
            { label: "Amount", cell: (r) => taka(r.amount) },
            { label: "Recurring", cell: (r) => (r.recurring ? "Monthly" : "One-time") },
            { label: "Students", cell: (r) => members.filter((m) => m.facilityId === r.id).length },
            {
              label: "Status",
              cell: (r) => (
                <Pill tone={r.active ? "success" : "neutral"}>
                  {r.active ? "Active" : "Inactive"}
                </Pill>
              ),
            },
            {
              label: "Principal Approval",
              cell: (r) => (
                <Pill tone={r.approved ? "success" : "brand"}>
                  {r.approved ? "Approved" : "Pending"}
                </Pill>
              ),
            },
            {
              label: "Action",
              cell: (r) => (
                <div className="flex gap-2">
                  {me && !priceApprovalCheck(r, me.id) && (
                    <GhostBtn
                      tone="success"
                      onClick={() => {
                        const err = fees.approveFacility(r.id, me.id);
                        if (err) toast.error(err);
                      }}
                    >
                      Approve
                    </GhostBtn>
                  )}
                  <GhostBtn onClick={() => setEdit(r)}>Edit</GhostBtn>
                </div>
              ),
            },
          ]}
        />
      </Card>
    </FeesPage>
  );
}
