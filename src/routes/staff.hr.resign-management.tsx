import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { EmpCell, HRPage, useStaff } from "@/components/app/hr-ui";
import { DataTable, GhostBtn } from "@/components/app/forms";
import { approvalTone } from "@/components/app/fees-ui";
import { usePayroll } from "@/lib/payroll-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { fmtDate } from "@/lib/portal-data";
import { useEmployee } from "@/lib/session";

export const Route = createFileRoute("/staff/hr/resign-management")({
  head: () => ({
    meta: [{ title: "Resign Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ResignManagement,
});

function ResignManagement() {
  const me = useEmployee();
  const list = usePayroll((s) => s.resigns);
  const emps = useStaff();
  const emp = (id: string) => emps.find((e) => e.id === id) ?? { id, name: id };
  const decide = async (id: string, status: "Approved" | "Rejected") => {
    const decision = status === "Approved" ? "Approve" : "Reject";
    const err = await payrollServer.decideResign(id, decision);
    if (err) return void toast.error(err);
    toast.success(`Resignation ${status.toLowerCase()}`);
  };
  return (
    <HRPage title="Resign Management" subtitle="Approve or reject resignations.">
      <Card>
        <DataTable
          rowKey={(r) => r.id}
          rows={list}
          empty="No resignation requests"
          cols={[
            { label: "Employee", cell: (r) => <EmpCell e={emp(r.empId)} />, primary: true },
            { label: "Requested", cell: (r) => fmtDate(r.createdOn) },
            { label: "Last day", cell: (r) => fmtDate(r.lastDay) },
            { label: "Reason", cell: (r) => r.reason },
            { label: "Approver", cell: (r) => emp(r.approverId).name },
            { label: "Status", cell: (r) => <Pill tone={approvalTone(r.status)}>{r.status}</Pill> },
            {
              label: "Action",
              cell: (r) =>
                r.status === "Pending" && r.empId !== me?.id && r.createdBy !== me?.id ? (
                  <div className="flex gap-1">
                    <GhostBtn tone="success" onClick={() => decide(r.id, "Approved")}>
                      Approve
                    </GhostBtn>
                    <GhostBtn tone="danger" onClick={() => decide(r.id, "Rejected")}>
                      Reject
                    </GhostBtn>
                  </div>
                ) : (
                  "—"
                ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}
