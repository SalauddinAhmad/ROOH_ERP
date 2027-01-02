import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Card } from "@/components/app/ui";
import { AcademicsPage, PickFirst } from "@/components/app/academics-ui";
import { FilterSelect, PrintBtn, inputCls } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { DAYS } from "@/lib/academic-store";
import { useAcademics } from "@/lib/academic-setup-client";

export const Route = createFileRoute("/staff/academics/teacher-routine")({
  head: () => ({
    meta: [{ title: "Teacher Routine — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: TeacherRoutinePage,
});

function TeacherRoutinePage() {
  const emps = useHR((s) => s.employees);
  const periods = useAcademics((s) => s.periods);
  const routine = useAcademics((s) => s.routine);
  const depts = useMemo(() => [...new Set(emps.map((e) => e.department))].sort(), [emps]);
  const [dept, setDept] = useState(""),
    [tid, setTid] = useState("");
  const teachers = emps.filter(
    (e) =>
      (!dept || e.department === dept) && (e.employeeType === "Academic" || e.role === "teacher"),
  );
  const t = emps.find((e) => e.id === tid);
  const cell = (day: (typeof DAYS)[number], i: number) => {
    const hit = Object.entries(routine).find(([, d]) => d[day]?.[i]?.teacherId === tid);
    return hit ? { cls: hit[0].replace("|", " - "), subject: hit[1][day]![i]!.subject } : null;
  };
  const load = tid ? DAYS.reduce((a, d) => a + periods.filter((_, i) => cell(d, i)).length, 0) : 0;
  return (
    <AcademicsPage
      title="Teacher Routine"
      subtitle="Each teacher’s week, built automatically from the class routines."
      action={tid ? <PrintBtn label="Print Routine" /> : undefined}
    >
      <Card>
        <div className="grid gap-2 sm:grid-cols-2 print:hidden">
          <FilterSelect
            value={dept}
            onChange={(d) => {
              setDept(d);
              setTid("");
            }}
            options={depts}
            placeholder="All departments"
          />
          <select
            value={tid}
            onChange={(e) => setTid(e.target.value)}
            className={inputCls}
            aria-label="Teacher"
          >
            <option value="">Select teacher</option>
            {teachers.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.id})
              </option>
            ))}
          </select>
        </div>
      </Card>
      {!t ? (
        <PickFirst what="a teacher" />
      ) : (
        <Card
          title={`${t.name} · ${t.designation}`}
          action={<span className="text-sm text-muted-foreground">{load} periods / week</span>}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-separate border-spacing-1.5 text-sm">
              <thead>
                <tr>
                  <th className="w-24 text-left text-xs">Day</th>
                  {periods.map((p) => (
                    <th
                      key={p.no}
                      className="rounded-xl bg-primary px-2 py-2 text-xs text-primary-foreground"
                    >
                      {p.no}
                      {["st", "nd", "rd"][p.no - 1] ?? "th"}
                      <span className="block font-normal opacity-75">{p.start}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((d) => (
                  <tr key={d}>
                    <th className="rounded-xl bg-brand/10 px-2 text-left text-xs font-bold text-primary">
                      {d}
                    </th>
                    {periods.map((_, i) => {
                      const c = cell(d, i);
                      return (
                        <td
                          key={i}
                          className={`rounded-xl border p-2 ${c ? "bg-brand/10" : "bg-muted/40"}`}
                        >
                          {c ? (
                            <>
                              <p className="font-semibold text-primary">{c.subject}</p>
                              <p className="text-xs text-muted-foreground">{c.cls}</p>
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </AcademicsPage>
  );
}
