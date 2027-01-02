import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useBranches } from "@/lib/branches-client";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { FeesPage } from "@/components/app/fees-ui";
import {
  ConfirmBox,
  DataTable,
  Field,
  FilterSelect,
  FormGrid,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  inputCls,
  parseForm,
  v,
} from "@/components/app/forms";
import { CLASSES } from "@/lib/student-store";
import { fees, useFees, type FeeInfo } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/fees/info")({
  head: () => ({
    meta: [{ title: "Fees Info — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: FeeInfoPage,
});
const schema = z.object({
  scope: z.enum(["Global", "Specific"]),
  branchId: z.string().default(""),
  typeName: v.req(60),
  recurring: z.enum(["Yes", "No"], { errorMap: () => ({ message: "must be selected" }) }),
  className: z.string().default(""),
  description: v.opt(120),
  amount: v.money(),
  confirm: confirmSchema,
});

function FeeInfoPage() {
  const rows = useFees((s) => s.feeInfos);
  const types = useFees((s) => s.feeTypes.filter((t) => t.approved).map((t) => t.name));
  const { branches, loaded: branchesLoaded } = useBranches();
  const [edit, setEdit] = useState<FeeInfo | null>(null);
  const [scope, setScope] = useState<"Global" | "Specific">("Specific");
  const [cls, setCls] = useState(""),
    [type, setType] = useState(""),
    [key, setKey] = useState(0);
  const shown = rows.filter(
    (r) => (!cls || r.className === cls || r.scope === "Global") && (!type || r.typeName === type),
  );

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (d.scope === "Specific" && !d.className)
      return void toast.error("Select a class for a specific fee");
    if (d.amount <= 0) return void toast.error("Amount must be more than 0");
    const err = await fees.saveFeeInfo({
      id: edit?.id,
      scope: d.scope,
      branchId: d.branchId,
      typeName: d.typeName,
      className: d.scope === "Global" ? "" : d.className,
      description: d.description,
      amount: Math.round(d.amount),
      recurring: d.recurring === "Yes",
      active: edit?.active ?? true,
    });
    if (err) return void toast.error(err);
    toast.success(edit ? "Fee updated" : "Fee added");
    setEdit(null);
    setKey((k) => k + 1);
  };
  const start = (r: FeeInfo) => {
    setEdit(r);
    setScope(r.scope);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <FeesPage
      title="Fees Info"
      subtitle="How much each fee costs — for all classes (Global) or one class (Specific)."
    >
      <Card title={edit ? `Edit ${edit.id}` : "Add fee amount"}>
        <form key={`${key}-${edit?.id ?? ""}`} onSubmit={submit} className="space-y-4" noValidate>
          <div className="flex gap-2">
            {(["Specific", "Global"] as const).map((o) => (
              <label
                key={o}
                className="flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand"
              >
                <input
                  type="radio"
                  name="scope"
                  value={o}
                  checked={scope === o}
                  onChange={() => setScope(o)}
                  className="size-4 accent-[var(--color-brand)]"
                />
                {o}
              </label>
            ))}
          </div>
          <FormGrid>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Campus</span>
              <select
                key={branchesLoaded ? "ready" : "loading"}
                name="branchId"
                defaultValue={edit?.branchId ?? ""}
                className={inputCls}
              >
                <option value="">All campuses</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <SelectField
              label="Fees Type"
              name="typeName"
              required
              options={types}
              defaultValue={edit?.typeName}
            />
            <SelectField
              label="Recurring"
              name="recurring"
              required
              options={["Yes", "No"]}
              defaultValue={edit ? (edit.recurring ? "Yes" : "No") : undefined}
            />
            {scope === "Specific" && (
              <SelectField
                label="Class"
                name="className"
                required
                options={CLASSES}
                defaultValue={edit?.className}
              />
            )}
            <Field label="Fees Description" name="description" defaultValue={edit?.description} />
            <Field
              label="Amount (৳)"
              name="amount"
              type="number"
              required
              min={1}
              defaultValue={edit?.amount}
            />
          </FormGrid>
          <ConfirmBox />
          <div className="flex gap-2">
            <SubmitBtn>{edit ? "Save" : "Add"}</SubmitBtn>
            {edit && <GhostBtn onClick={() => setEdit(null)}>Cancel</GhostBtn>}
          </div>
        </form>
      </Card>
      <Card title={`Fee amounts (${shown.length})`}>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <FilterSelect value={cls} onChange={setCls} options={CLASSES} placeholder="All classes" />
          <FilterSelect
            value={type}
            onChange={setType}
            options={types}
            placeholder="All fee types"
          />
        </div>
        <DataTable
          rowKey={(r) => r.id}
          rows={shown}
          cols={[
            { label: "ID", cell: (r) => r.id },
            { label: "Fee Type", cell: (r) => r.typeName, primary: true },
            {
              label: "Class",
              cell: (r) =>
                r.scope === "Global" ? <Pill tone="info">All classes</Pill> : r.className,
            },
            { label: "Description", cell: (r) => r.description || "—" },
            { label: "Amount", cell: (r) => <b>{taka(r.amount)}</b> },
            { label: "Recurring", cell: (r) => (r.recurring ? "Monthly" : "One-time") },
            {
              label: "Status",
              cell: (r) => (
                <Pill tone={r.active ? "success" : "neutral"}>
                  {r.active ? "Active" : "Inactive"}
                </Pill>
              ),
            },
            {
              label: "Action",
              cell: (r) => (
                <div className="flex gap-2">
                  <GhostBtn onClick={() => start(r)}>Edit</GhostBtn>
                  <GhostBtn
                    onClick={() =>
                      void fees.toggleFeeInfo(r.id).then((err) => err && toast.error(err))
                    }
                  >
                    {r.active ? "Deactivate" : "Activate"}
                  </GhostBtn>
                </div>
              ),
            },
          ]}
        />
      </Card>
    </FeesPage>
  );
}
