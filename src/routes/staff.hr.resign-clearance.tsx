import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Circle } from "lucide-react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { HRPage, useStaff } from "@/components/app/hr-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { CLEARANCE_DEPTS, usePayroll } from "@/lib/payroll-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/resign-clearance")({
  head: () => ({
    meta: [{ title: "Resign Clearance — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Clearance,
});

function Clearance() {
  const list = usePayroll((s) => s.resigns).filter((r) => r.status === "Approved");
  const emps = useStaff();
  return (
    <HRPage
      title="Resign Clearance"
      subtitle="Each department confirms that books, assets, dues and handover are cleared."
    >
      {!list.length ? (
        <PickFirst what="an approved resignation in Resign Management" />
      ) : (
        list.map((r) => {
          const e = emps.find((x) => x.id === r.empId);
          const done = CLEARANCE_DEPTS.filter((d) => r.clearance[d]).length;
          return (
            <Card
              key={r.id}
              title={`${e?.name ?? r.empId} (${r.empId}) · last day ${fmtDate(r.lastDay)}`}
              action={
                <Pill tone={done === CLEARANCE_DEPTS.length ? "success" : "brand"}>
                  {done}/{CLEARANCE_DEPTS.length} cleared
                </Pill>
              }
            >
              <div className="grid gap-2 sm:grid-cols-5">
                {CLEARANCE_DEPTS.map((d) => {
                  const ok = Boolean(r.clearance[d]);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={ok}
                      onClick={async () => {
                        const err = await payrollServer.setClearance(r.id, d, !ok);
                        if (err) toast.error(err);
                      }}
                      className={`flex min-h-12 items-center gap-2 rounded-2xl border px-3 text-left text-sm font-semibold transition ${ok ? "border-success bg-success-soft text-success" : "text-primary hover:bg-muted"}`}
                    >
                      {ok ? <CheckCircle2 className="size-5" /> : <Circle className="size-5" />} {d}
                    </button>
                  );
                })}
              </div>
            </Card>
          );
        })
      )}
    </HRPage>
  );
}
