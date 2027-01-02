import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/app/ui";
import { EmpCell, HRPage, empOptions, useStaff } from "@/components/app/hr-ui";
import { DateField } from "@/components/app/DateField";
import { DataTable, inputCls } from "@/components/app/forms";
import { EXIT_REASONS, usePayroll } from "@/lib/payroll-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/hr/exit-interview")({
  head: () => ({
    meta: [{ title: "Exit Interview — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ExitInterview,
});

const SUPERVISOR = [
  "Extremely helpful",
  "Helpful",
  "Not so helpful",
  "Discouraging behavior",
  "Other",
];

function ExitInterview() {
  const emps = useStaff();
  const list = usePayroll((s) => s.interviews);
  const [empId, setEmp] = useState(""),
    [date, setDate] = useState(today());
  const [reasons, setReasons] = useState<string[]>([]),
    [strongest, setStrongest] = useState(""),
    [improve, setImprove] = useState(""),
    [supervisor, setSup] = useState(""),
    [rating, setRating] = useState(0);
  const submit = async () => {
    if (!empId || !reasons.length || !supervisor || !rating)
      return void toast.error(
        "Choose employee, at least one reason, supervisor feedback and a rating",
      );
    const err = await payrollServer.addInterview({
      employeeId: empId,
      day: date,
      reasons,
      strongest: strongest.slice(0, 500),
      improve: improve.slice(0, 500),
      supervisor,
      rating,
    });
    if (err) return void toast.error(err);
    toast.success("Exit interview saved");
    setEmp("");
    setReasons([]);
    setStrongest("");
    setImprove("");
    setSup("");
    setRating(0);
  };
  const chip = (on: boolean) =>
    `min-h-11 rounded-2xl border px-3 text-left text-sm font-semibold transition ${on ? "border-brand bg-brand/10 text-brand" : "text-primary hover:bg-muted"}`;
  return (
    <HRPage
      title="Exit Interview"
      subtitle="Why staff leave — feedback that helps the school improve."
    >
      <Card>
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Employee</span>
              <select
                value={empId}
                onChange={(e) => setEmp(e.target.value)}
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
            <DateField label="Date" value={date} onChange={setDate} />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">
              Main reasons for leaving
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {EXIT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={reasons.includes(r)}
                  onClick={() =>
                    setReasons((x) => (x.includes(r) ? x.filter((y) => y !== r) : [...x, r]))
                  }
                  className={chip(reasons.includes(r))}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-semibold text-muted-foreground">
              What do you think about our strongest point?
              <input
                value={strongest}
                onChange={(e) => setStrongest(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-muted-foreground">
              Is there any area we should develop?
              <input
                value={improve}
                onChange={(e) => setImprove(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Your supervisor was…</p>
            <div className="grid gap-2 sm:grid-cols-5">
              {SUPERVISOR.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={supervisor === r}
                  onClick={() => setSup(r)}
                  className={chip(supervisor === r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">
              Overall experience (1–5)
            </p>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={rating === n}
                  onClick={() => setRating(n)}
                  className={`size-12 rounded-2xl border text-lg font-bold ${rating >= n ? "border-brand bg-brand text-brand-foreground" : "text-primary"}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={submit}
            className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
          >
            Submit
          </button>
        </div>
      </Card>
      <Card title={`Interviews (${list.length})`}>
        <DataTable
          rowKey={(i) => i.id}
          rows={list}
          empty="No exit interview yet"
          cols={[
            {
              label: "Employee",
              cell: (i) => (
                <EmpCell e={emps.find((e) => e.id === i.empId) ?? { id: i.empId, name: i.empId }} />
              ),
              primary: true,
            },
            { label: "Date", cell: (i) => fmtDate(i.date) },
            { label: "Reasons", cell: (i) => i.reasons.join(", ") },
            { label: "Supervisor", cell: (i) => i.supervisor },
            { label: "Rating", cell: (i) => `${i.rating}/5` },
          ]}
        />
      </Card>
    </HRPage>
  );
}
