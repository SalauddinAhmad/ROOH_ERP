import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect, empOptions, useMonth } from "@/components/app/hr-ui";
import { DataTable, GhostBtn, inputCls } from "@/components/app/forms";
import { approvalTone } from "@/components/app/fees-ui";
import { amountOf, cleanAmount } from "@/lib/amount";
import { useHR } from "@/lib/hr-store";
import { payroll, profileOf, usePayroll } from "@/lib/payroll-store";
import { monthLabel } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";
import { useEmployee } from "@/lib/session";

export const Route = createFileRoute("/staff/hr/salary-management")({
  head: () => ({
    meta: [{ title: "Salary Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SalaryManagement,
});

function SalaryManagement() {
  const me = useEmployee();
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  const [empId, setEmp] = useState(""),
    [inc, setInc] = useState(""),
    [month, setMonth] = useMonth();
  const e = emps.find((x) => x.id === empId);
  const prev = e ? profileOf(e, ps).gross : 0;
  const create = () => {
    if (!e) return void toast.error("Select an employee");
    const err = payroll.addIncrement(e.id, prev, amountOf(inc), month, me?.id ?? "");
    if (err) return void toast.error(err);
    toast.success("Increment sent for approval");
    setInc("");
  };
  const decide = (id: string, status: "Approved" | "Rejected") => {
    const err = payroll.decideIncrement(id, status, me?.id ?? "");
    if (err) return void toast.error(err);
    toast.success(`Increment ${status.toLowerCase()}`);
  };
  return (
    <HRPage
      title="Salary Management"
      subtitle="Salary increments — approved increments update the gross salary used in payroll."
    >
      <Card title="Create increment">
        <div className="grid items-end gap-3 sm:grid-cols-4">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-xs font-semibold text-muted-foreground">Employee</span>
            <select
              value={empId}
              onChange={(x) => setEmp(x.target.value)}
              className={inputCls}
              aria-label="Employee"
            >
              <option value="">Select employee</option>
              {empOptions(emps).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">Increment (৳)</span>
            <input
              inputMode="decimal"
              value={inc}
              onChange={(x) => setInc(cleanAmount(x.target.value, { negative: true }).slice(0, 10))}
              className={inputCls}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">Applicable month</span>
            <MonthSelect value={month} onChange={setMonth} />
          </label>
        </div>
        {e && (
          <p className="mt-3 text-sm">
            Current gross {taka(prev)} → new gross{" "}
            <b className="text-brand">{taka(prev + amountOf(inc))}</b>
          </p>
        )}
        <button
          type="button"
          onClick={create}
          className="mt-4 h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
        >
          Create
        </button>
      </Card>
      <Card title="Increments">
        <DataTable
          rowKey={(i) => i.id}
          rows={ps.increments}
          empty="No increment yet"
          cols={[
            {
              label: "Employee",
              cell: (i) => (
                <EmpCell e={emps.find((x) => x.id === i.empId) ?? { id: i.empId, name: i.empId }} />
              ),
              primary: true,
            },
            { label: "Previous salary", cell: (i) => taka(i.previous) },
            { label: "Increment", cell: (i) => taka(i.increment) },
            { label: "New salary", cell: (i) => taka(i.next) },
            { label: "Applicable month", cell: (i) => monthLabel(i.month) },
            { label: "Status", cell: (i) => <Pill tone={approvalTone(i.status)}>{i.status}</Pill> },
            {
              label: "Action",
              cell: (i) =>
                i.status !== "Pending" ? (
                  "—"
                ) : i.createdBy === me?.id || i.empId === me?.id ? (
                  <span className="text-xs text-muted-foreground">Another person must decide</span>
                ) : (
                  <div className="flex gap-1">
                    <GhostBtn tone="success" onClick={() => decide(i.id, "Approved")}>
                      Approve
                    </GhostBtn>
                    <GhostBtn tone="danger" onClick={() => decide(i.id, "Rejected")}>
                      Reject
                    </GhostBtn>
                  </div>
                ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}
