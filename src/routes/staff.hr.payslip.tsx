import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/app/ui";
import { HRPage, MonthSelect, Payslip, empOptions, useMonth } from "@/components/app/hr-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { PrintBtn, inputCls } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { payslipOf, usePayroll } from "@/lib/payroll-store";

export const Route = createFileRoute("/staff/hr/payslip")({
  head: () => ({ meta: [{ title: "Payslip — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: PayslipPage,
});

function PayslipPage() {
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  const [month, setMonth] = useMonth();
  const [empId, setEmp] = useState("");
  const run = ps.runs[month];
  const list = empId === "*" ? emps : emps.filter((e) => e.id === empId);
  const rows = list.map((e) => run?.submitted ? run.rows.find((r) => r.empId === e.id) ?? payslipOf(e, month, ps) : payslipOf(e, month, ps));
  return (
    <HRPage title="Payslip" subtitle="Printable salary slip for one employee or everyone." action={<PrintBtn label="Print payslips" />}>
      <div className="print:hidden"><Card><div className="grid gap-2 sm:grid-cols-3"><MonthSelect value={month} onChange={setMonth} />
        <select value={empId} onChange={(e) => setEmp(e.target.value)} className={inputCls} aria-label="Employee"><option value="">Select employee</option><option value="*">All employees</option>{empOptions(emps).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      </div></Card></div>
      {!rows.length ? <PickFirst what="an employee" /> : <div className="space-y-6">{rows.map((r) => <Payslip key={r.empId} r={r} month={month} submitted={Boolean(run?.submitted)} />)}</div>}
    </HRPage>
  );
}
