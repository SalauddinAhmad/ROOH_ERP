import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Pill } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { useEmployeeCtx } from "@/components/app/context";
import { Button } from "@/components/ui/button";
import { HrData } from "@/components/app/HrData";
import { leaveLeft, leaveTone, leaveYear, type LeaveStatus } from "@/lib/hr-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { usePayroll } from "@/lib/payroll-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/leave-requests")({
  head: () => ({ meta: [{ title: "Leave Requests — ROOH Staff Workspace" }] }),
  component: () => (
    <RequirePerm perm="leave.approve">
      <HrData>
        <LeaveRequests />
      </HrData>
    </RequirePerm>
  ),
});

const FILTERS: ("All" | LeaveStatus)[] = ["Pending", "Approved", "Rejected", "All"];

function LeaveRequests() {
  const me = useEmployeeCtx();
  const leaves = usePayroll((s) => s.people?.leaves) ?? [];
  const employees = usePayroll((s) => s.people?.employees) ?? [];
  const [busy, setBusy] = useState(false);
  const decide = async (id: string, decision: "Approve" | "Reject") => {
    setBusy(true);
    const error = await payrollServer.decideLeave(id, decision);
    setBusy(false);
    if (error) toast.error(error);
    else if (decision === "Reject") toast("Leave rejected");
    else toast.success("Leave approved");
  };
  const [f, setF] = useState<(typeof FILTERS)[number]>("Pending");
  const list = leaves.filter((l) => f === "All" || l.status === f);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leave requests"
        subtitle={`${leaves.filter((l) => l.status === "Pending").length} waiting for a decision`}
      />
      <div className="flex gap-2 overflow-x-auto">
        {FILTERS.map((x) => (
          <button
            key={x}
            onClick={() => setF(x)}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium ${f === x ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}
          >
            {x}
          </button>
        ))}
      </div>
      <Card>
        {list.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Nothing here.</p>
        ) : (
          <div className="divide-y">
            {list.map((l) => {
              const emp = employees.find((e) => e.id === l.empId);
              const left = emp ? leaveLeft(emp, l.type, leaves, leaveYear(l)) : 0;
              return (
                <div key={l.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{emp?.name ?? l.empId}</p>
                      <Pill tone={leaveTone(l.status)}>{l.status}</Pill>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {emp?.designation} · {l.type} leave · {l.days} day{l.days > 1 ? "s" : ""} ·{" "}
                      {fmtDate(l.from)}
                      {l.to !== l.from ? ` – ${fmtDate(l.to)}` : ""} · {left} left
                    </p>
                    <p className="mt-1 text-sm">{l.reason}</p>
                    <p className="text-xs text-muted-foreground">
                      Contact {l.contact}
                      {l.decidedBy ? ` · decided by ${l.decidedBy}` : ""}
                    </p>
                  </div>
                  {l.status === "Pending" && l.empId !== me.id && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-lg"
                        onClick={() => decide(l.id, "Reject")}
                        disabled={busy}
                      >
                        <X className="size-4" /> Reject
                      </Button>
                      <Button
                        size="sm"
                        className="rounded-lg bg-success text-primary-foreground hover:bg-success/90"
                        onClick={() => decide(l.id, "Approve")}
                        disabled={busy}
                      >
                        <Check className="size-4" /> Approve
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
