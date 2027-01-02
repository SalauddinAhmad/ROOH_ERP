import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import {
  EmpCell,
  HRPage,
  MonthSelect,
  empOptions,
  useMonth,
  useStaff,
  useStaffName,
} from "@/components/app/hr-ui";
import { useEmployeeCtx } from "@/components/app/context";
import { DataTable, GhostBtn, inputCls } from "@/components/app/forms";
import { approvalTone } from "@/components/app/fees-ui";
import { amountOf, cleanAmount, roundTaka } from "@/lib/amount";
import {
  arrearsLeftToSettle,
  arrearsOf,
  grossOf,
  hasApprovedSalary,
  usePayroll,
  type Increment,
} from "@/lib/payroll-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { monthLabel } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/salary-management")({
  head: () => ({
    meta: [{ title: "Salary Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SalaryManagement,
});

function SalaryManagement() {
  const me = useEmployeeCtx();
  const emps = useStaff();
  const nameOf = useStaffName();
  const [busy, setBusy] = useState(false);
  const ps = usePayroll((s) => s);
  const [empId, setEmp] = useState(""),
    [inc, setInc] = useState(""),
    [month, setMonth] = useMonth();
  const e = emps.find((x) => x.id === empId);
  const prev = e ? grossOf(e, month, ps) : 0;
  const amount = amountOf(inc);
  const create = async () => {
    if (!e) return void toast.error("Select an employee");
    setBusy(true);
    const err = await payrollServer.proposeSalary(e.id, amount, month);
    setBusy(false);
    if (err) return void toast.error(err);
    toast.success("Salary change sent for approval");
    setInc("");
  };
  const decide = async (id: string, status: "Approved" | "Rejected") => {
    setBusy(true);
    const err = await payrollServer.decideSalary(id, status === "Approved" ? "Approve" : "Reject");
    setBusy(false);
    if (err) return void toast.error(err);
    toast.success(`Salary change ${status.toLowerCase()}`);
  };
  return (
    <HRPage
      title="Salary Management"
      subtitle="First salary, increments and cuts. Nothing changes until a second person approves it."
    >
      <Card title="Create salary change">
        <div className="grid items-end gap-3 sm:grid-cols-4">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs font-semibold text-muted-foreground">Employee</span>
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
            <span className="block text-xs font-semibold text-muted-foreground">
              {e && !prev ? "First salary (৳)" : "Increment (৳)"}
            </span>
            <input
              inputMode="decimal"
              value={inc}
              onChange={(x) => setInc(cleanAmount(x.target.value, { negative: true }).slice(0, 10))}
              className={inputCls}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-muted-foreground">Starts from</span>
            <MonthSelect value={month} onChange={setMonth} label="Starts from" />
          </label>
        </div>
        {e && (
          <p className="mt-3 text-sm">
            {monthLabel(month)}: {prev ? `gross ${taka(prev)}` : "no salary yet"}
            {amount !== 0 && (
              <>
                {" "}
                → new gross <b className="text-brand">{taka(roundTaka(prev + amount))}</b>
              </>
            )}
          </p>
        )}
        {e && prev > 0 && !hasApprovedSalary(e, ps) && (
          <p className="mt-2 text-sm">
            Nobody approved this salary yet. Leave the amount empty to send it for approval as it
            is.
          </p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          The new salary counts from the month you choose. If that month's salary is already
          submitted, the difference is paid as arrears with the next salary. Write a minus amount to
          lower a salary. Leave the amount empty to pay a submitted month that the employee was
          missing from.
        </p>
        <button
          type="button"
          onClick={create}
          disabled={busy}
          className="mt-4 h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
        >
          Send for approval
        </button>
      </Card>
      <Card title="Salary changes">
        <DataTable
          rowKey={(i) => i.id}
          rows={ps.increments}
          empty="No salary change yet"
          cols={[
            {
              label: "Employee",
              cell: (i) => <EmpCell e={{ id: i.empId, name: nameOf(i.empId) }} />,
              primary: true,
            },
            {
              label: "Previous salary",
              cell: (i) => (i.previous ? taka(i.previous) : "First salary"),
            },
            { label: "Increment", cell: (i) => taka(i.increment) },
            { label: "New salary", cell: (i) => taka(i.next) },
            { label: "Starts from", cell: (i) => monthLabel(i.month) },
            { label: "Arrears", cell: (i) => <ArrearsCell change={i} /> },
            {
              label: "Written by",
              cell: (i) => (i.createdBy ? nameOf(i.createdBy) : "—"),
            },
            {
              label: "Status",
              cell: (i) => (
                <span>
                  <Pill tone={approvalTone(i.status)}>{i.status}</Pill>
                  {i.decidedBy && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      by {nameOf(i.decidedBy)}
                    </span>
                  )}
                </span>
              ),
            },
            {
              label: "Action",
              cell: (i) =>
                i.status !== "Pending" ? (
                  "—"
                ) : i.createdBy === me.id || i.empId === me.id ? (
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

/** What a change owes for months that are already submitted, and the salary that pays it. */
function ArrearsCell({ change }: { change: Increment }) {
  const pending = change.status === "Pending";
  const ps = usePayroll((s) => s);
  const owed = pending ? arrearsOf(change, ps) : (change.arrears ?? []);
  const last = owed.at(-1);
  if (!last) return "—";
  const paidWith = arrearsLeftToSettle(change.empId, last.month, ps)
    ? "the final settlement"
    : "the next salary";
  const status = change.arrearsPaidIn
    ? `Paid with ${monthLabel(change.arrearsPaidIn)}`
    : change.arrearsSettled
      ? "Included in the final settlement"
      : `${pending ? "If approved, with" : "With"} ${paidWith}`;
  return (
    <span>
      {owed.map((a) => (
        <span key={a.month} className="block">
          {monthLabel(a.month)}: {taka(a.pay)}
        </span>
      ))}
      <span className="block text-xs text-muted-foreground">{status}</span>
    </span>
  );
}
