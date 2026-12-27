import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { HRPage, MonthSelect, useMonth } from "@/components/app/hr-ui";
import { DataTable, FilterSelect, PrintBtn } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { PAY_TYPES, profileOf, salarySheet, sheetStatus, usePayroll } from "@/lib/payroll-store";
import { monthLabel } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/bank-salary")({
  head: () => ({
    meta: [{ title: "Bank Salary — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: BankSalary,
});

function BankSalary() {
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  const [month, setMonth] = useMonth();
  const [type, setType] = useState<string>("Bank Account");
  const approved = sheetStatus(month, ps) === "Approved";
  const sheet = salarySheet(month, ps);
  const rows = emps
    .flatMap((e) => {
      const r = sheet.find((x) => x.empId === e.id);
      return r ? [{ e, p: profileOf(e, ps), r }] : [];
    })
    .filter((x) => !type || x.r.payType === type);
  return (
    <HRPage
      title="Bank Salary"
      subtitle={`Payment list for the bank or cash desk · ${monthLabel(month)}`}
      action={<PrintBtn />}
    >
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <MonthSelect value={month} onChange={setMonth} />
          <FilterSelect
            value={type}
            onChange={setType}
            options={PAY_TYPES}
            placeholder="All payable types"
          />
          <Pill tone={approved ? "success" : "danger"}>
            {approved
              ? "Approved for payment"
              : "Not approved by the Managing Director — do not pay yet"}
          </Pill>
        </div>
      </Card>
      <Card>
        <DataTable
          rowKey={(x) => x.e.id}
          rows={rows}
          empty="No employee for this payable type"
          cols={[
            { label: "SL.", cell: (x) => rows.indexOf(x) + 1 },
            { label: "Employee ID", cell: (x) => <span className="font-mono">{x.e.id}</span> },
            { label: "Employee name", cell: (x) => x.e.name, primary: true },
            { label: "Designation", cell: (x) => x.e.designation },
            { label: "Department", cell: (x) => x.e.department },
            {
              label: "Account",
              cell: (x) =>
                x.r.payType === "Cash" ? (
                  "Cash"
                ) : x.p.accountNo ? (
                  `${x.p.bankName} · ${x.p.accountNo}`
                ) : (
                  <Pill tone="danger">Missing account</Pill>
                ),
            },
            { label: "Payable amount", cell: (x) => <b className="text-brand">{taka(x.r.net)}</b> },
          ]}
        />
        <p className="mt-3 text-right text-sm font-bold text-primary">
          Total: {taka(rows.reduce((a, x) => a + x.r.net, 0))}
        </p>
      </Card>
    </HRPage>
  );
}
