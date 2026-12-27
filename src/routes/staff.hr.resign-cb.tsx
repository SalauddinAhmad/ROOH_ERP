import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { useEmployeeCtx } from "@/components/app/context";
import { EmpCell, HRPage } from "@/components/app/hr-ui";
import { DataTable, GhostBtn, inputCls } from "@/components/app/forms";
import { amountOf, cleanAmount } from "@/lib/amount";
import { useHR } from "@/lib/hr-store";
import { monthLabel } from "@/lib/fee-store";
import { CLEARANCE_DEPTS, finalPayOf, payroll, usePayroll, type Resign } from "@/lib/payroll-store";
import { fmtDate, taka } from "@/lib/portal-data";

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
  const me = useEmployeeCtx();
  const e = useHR((s) => s.employees.find((x) => x.id === r.empId));
  const ps = usePayroll((s) => s);
  const final = finalPayOf(r, ps);
  const [payable, setPayable] = useState(String(final?.arrears ?? 0)),
    [deduction, setDeduction] = useState(String(final?.overpaid ?? 0)),
    [note, setNote] = useState("");
  const save = () => {
    const p = amountOf(payable),
      d = amountOf(deduction);
    const err = payroll.settle(r.id, p, d, note.slice(0, 300), me.id);
    if (err) return void toast.error(err);
    toast.success("Final settlement saved");
    onClose();
  };
  return (
    <Card
      title={`Settlement — ${e?.name ?? r.empId}`}
      action={<GhostBtn onClick={onClose}>Close</GhostBtn>}
    >
      <div className="mb-3 space-y-1 text-sm text-muted-foreground">
        {final?.missing ? (
          <p className="text-destructive">
            Last working day {fmtDate(r.lastDay)}. The salary sheet of {monthLabel(final.month)} was
            submitted without this employee, so it paid nothing. If that month is not in the arrears
            below, first send a salary change with an empty amount for it in Salary Management and
            have it approved. No salary change is possible after the settlement.
          </p>
        ) : final ? (
          <p>
            Last working day {fmtDate(r.lastDay)}. The salary of {monthLabel(final.month)} (
            {taka(final.salary)}) {final.submitted ? "was paid" : "will be paid"} with the salary
            sheet, so do not add it here.
          </p>
        ) : (
          <p className="text-destructive">
            Last working day {fmtDate(r.lastDay)}.{" "}
            {e
              ? `This employee has a new joining date, ${fmtDate(e.joined)}, so nothing can be suggested.`
              : "This employee is not in the staff list, so nothing can be suggested."}{" "}
            Check the salary sheets from {monthLabel(r.lastDay.slice(0, 7))} by hand.
          </p>
        )}
        {final && final.arrears > 0 && (
          <p>
            Suggested payable: {taka(final.arrears)} arrears after tax that no salary sheet pays.
          </p>
        )}
        {final && final.overpaid > 0 && (
          <p>
            Suggested deduction: {taka(final.overpaid)} already paid for days after the last working
            day.
          </p>
        )}
        <p>Add leave encashment or gratuity if applicable.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-muted-foreground">
          Total payable (৳)
          <input
            inputMode="decimal"
            value={payable}
            onChange={(x) => setPayable(cleanAmount(x.target.value))}
            className={inputCls}
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Deductions (৳)
          <input
            inputMode="decimal"
            value={deduction}
            onChange={(x) => setDeduction(cleanAmount(x.target.value))}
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
