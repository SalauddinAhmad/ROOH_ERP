import { useEmployee } from "@/lib/session";
import { deletionCheck } from "@/lib/hr-store";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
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
import { fees, useFees } from "@/lib/fee-store";

export const Route = createFileRoute("/staff/fees/discount-types")({
  head: () => ({
    meta: [
      { title: "Discount Type — ROOH ERP" },
      { name: "description", content: "Discount Type in the ROOH International School workspace." },
      { property: "og:title", content: "Discount Type — ROOH ERP" },
      {
        property: "og:description",
        content: "Discount Type in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DiscountTypesPage,
});
const schema = z.object({ name: v.req(60), confirm: confirmSchema });

function DiscountTypesPage() {
  const me = useEmployee();
  const removable = !!me && !deletionCheck(me.id);
  const rows = useFees((s) => s.discountTypes);
  const used = useFees((s) => s.discounts);
  const [key, setKey] = useState(0);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = await fees.addDiscountType(d.name);
    if (err) return void toast.error(err);
    toast.success("Discount type added");
    setKey((k) => k + 1);
  };
  return (
    <FeesPage title="Discount Type" subtitle="Reasons a student can get a fee discount.">
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Add discount type">
          <form key={key} onSubmit={add} className="space-y-4" noValidate>
            <Field label="Discount Type" name="name" required />
            <ConfirmBox />
            <SubmitBtn>Add</SubmitBtn>
          </form>
        </Card>
        <Card title={`Discount types (${rows.length})`} className="lg:col-span-2">
          <DataTable
            rowKey={(r) => r.id}
            rows={rows}
            cols={[
              { label: "Discount Type", cell: (r) => r.name, primary: true },
              {
                label: "Students",
                cell: (r) =>
                  used.filter((d) => d.typeName === r.name && d.status !== "Rejected").length,
              },
              {
                label: "Action",
                cell: (r) =>
                  removable ? (
                    <GhostBtn
                      tone="danger"
                      onClick={() => {
                        void fees.removeDiscountType(r.id).then((e) => {
                          if (e) toast.error(e);
                        });
                      }}
                    >
                      Remove
                    </GhostBtn>
                  ) : null,
              },
            ]}
          />
        </Card>
      </div>
    </FeesPage>
  );
}
