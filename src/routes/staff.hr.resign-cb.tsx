import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { EmpCell, HRPage } from "@/components/app/hr-ui";
import { DataTable, GhostBtn, inputCls } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { CLEARANCE_DEPTS, payroll, payslipOf, usePayroll, type Resign } from "@/lib/payroll-store";
import { fmtDate, taka } from "@/lib/portal-data";
import { thisMonth } from "@/lib/dates";

export const Route = createFileRoute("/staff/hr/resign-cb")({
  head: () => ({
    meta: [{ title: "Resign C&B — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ResignCB,
});

function ResignCB() {
  const list = usePayroll((s) => s.resigns).filter((r) => r.status === "Approved");
  const emps = useHR((s) => s.employees);
  const [open, setOpen] = useState<Resign | null>(null);
  const emp = (id: string) => emps.find((e) => e.id === id);
  return (
    <HRPage
      title="Resign C&B"
      subtitle="Final compensation & benefits settlement after full clearance."
    >
      <Card>
        <DataTable
          rowKey={(r) => r.id}
          rows={list}
          empty="No approved resignation"
          cols={[
            {
              label: "Employee",
              cell: (r) => <EmpCell e={emp(r.empId) ?? { id: r.empId, name: r.empId }} />,
              primary: true,
            },
            { label: "Designation", cell: (r) => emp(r.empId)?.designation ?? "—" },
            { label: "Department", cell: (r) => emp(r.empId)?.department ?? "—" },
            {
              label: "Clearance",
              cell: (r) => {
                const n = CLEARANCE_DEPTS.filter((d) => r.clearance[d]).length;
                return (
                  <Pill tone={n === CLEARANCE_DEPTS.length ? "success" : "neutral"}>
                    {n}/{CLEARANCE_DEPTS.length}
                  </Pill>
                );
              },
            },
            {
              label: "Settlement",
              cell: (r) =>
                r.settlement ? (
                  <Pill tone="success">
                    {taka(r.settlement.payable - r.settlement.deduction)} ·{" "}
                    {fmtDate(r.settlement.settledOn)}
                  </Pill>
                ) : (
                  <GhostBtn onClick={() => setOpen(r)}>Add New C&B</GhostBtn>
                ),
            },
          ]}
        />
      </Card>
      {open && <Settle key={open.id} r={open} onClose={() => setOpen(null)} />}
    </HRPage>
  );
}

function Settle({ r, onClose }: { r: Resign; onClose: () => void }) {
  const e = useHR((s) => s.employees.find((x) => x.id === r.empId));
  const ps = usePayroll((s) => s);
  const slip = e ? payslipOf(e, r.lastDay.slice(0, 7) || thisMonth(), ps) : null;
  const [payable, setPayable] = useState(String(slip?.net ?? 0)),
    [deduction, setDeduction] = useState("0"),
    [note, setNote] = useState("");
  const save = () => {
    const p = Number(payable),
      d = Number(deduction);
    if (!Number.isFinite(p) || !Number.isFinite(d) || p < 0 || d < 0)
      return void toast.error("Amounts must be 0 or more");
    const err = payroll.settle(r.id, p, d, note.slice(0, 300));
    if (err) return void toast.error(err);
    toast.success("Final settlement saved");
    onClose();
  };
  return (
    <Card
      title={`Settlement — ${e?.name ?? r.empId}`}
      action={<GhostBtn onClick={onClose}>Close</GhostBtn>}
    >
      <p className="mb-3 text-sm text-muted-foreground">
        Suggested payable is the last month's net salary from the payroll rule. Add leave encashment
        or gratuity if applicable.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-muted-foreground">
          Total payable (৳)
          <input
            inputMode="numeric"
            value={payable}
            onChange={(x) => setPayable(x.target.value.replace(/[^\d.]/g, ""))}
            className={inputCls}
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Deductions (৳)
          <input
            inputMode="numeric"
            value={deduction}
            onChange={(x) => setDeduction(x.target.value.replace(/[^\d.]/g, ""))}
            className={inputCls}
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Note
          <input value={note} onChange={(x) => setNote(x.target.value)} className={inputCls} />
        </label>
      </div>
      <button
        type="button"
        onClick={save}
        className="mt-4 h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
      >
        Save settlement
      </button>
    </Card>
  );
}
