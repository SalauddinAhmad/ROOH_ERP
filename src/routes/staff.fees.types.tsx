import { useEmployee } from "@/lib/session";
import { deletionCheck } from "@/lib/hr-store";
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
  GhostBtn,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { fees, priceApprovalCheck, useFees } from "@/lib/fee-store";

export const Route = createFileRoute("/staff/fees/types")({
  head: () => ({
    meta: [
      { title: "Fees Type — ROOH ERP" },
      { name: "description", content: "Fees Type in the ROOH International School workspace." },
      { property: "og:title", content: "Fees Type — ROOH ERP" },
      {
        property: "og:description",
        content: "Fees Type in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FeeTypesPage,
});
const schema = z.object({ name: v.req(60), confirm: confirmSchema });

function FeeTypesPage() {
  const me = useEmployee();
  const removable = !!me && !deletionCheck(me.id);
  const rows = useFees((s) => s.feeTypes);
  const [key, setKey] = useState(0);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = await fees.addFeeType(d.name);
    if (err) return void toast.error(err);
    toast.success("Fee type added — waiting for approval");
    setKey((k) => k + 1);
  };
  return (
    <FeesPage
      title="Fees Type"
      subtitle="Kinds of fees the school charges. New types need approval before use."
    >
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Add fee type">
          <form key={key} onSubmit={add} className="space-y-4" noValidate>
            <Field label="Fees Type" name="name" required placeholder="e.g. Lab Fee" />
            <ConfirmBox />
            <SubmitBtn>Add</SubmitBtn>
          </form>
        </Card>
        <Card title={`Fee types (${rows.length})`} className="lg:col-span-2">
          <DataTable
            rowKey={(r) => r.id}
            rows={rows}
            cols={[
              { label: "Fee ID", cell: (r) => r.id },
              { label: "Fee Type", cell: (r) => r.name, primary: true },
              {
                label: "Approval Status",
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
                          void fees.approveFeeType(r.id).then((err) => {
                            if (err) toast.error(err);
                          });
                        }}
                      >
                        Approve
                      </GhostBtn>
                    )}
                    {removable && (
                      <GhostBtn
                        tone="danger"
                        onClick={() => {
                          void fees.removeFeeType(r.id).then((e) => {
                            if (e) toast.error(e);
                          });
                        }}
                      >
                        Remove
                      </GhostBtn>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </FeesPage>
  );
}
