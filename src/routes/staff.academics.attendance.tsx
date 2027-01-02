import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCheck, Clock, UserCheck, UserX } from "lucide-react";
import { Card, StatCard } from "@/components/app/ui";
import {
  AcademicsPage,
  PickFirst,
  useClassPicker,
  useClassStudents,
} from "@/components/app/academics-ui";
import { DateField } from "@/components/app/DateField";
import { FilterSelect, GhostBtn } from "@/components/app/forms";
import { fullName } from "@/lib/student-store";
import { fetchRegister, saveRegister } from "@/lib/academic-records-client";
import { autoComplete } from "@/lib/workflow-store";
import { TERMS, attendanceStats, classKey, type Mark } from "@/lib/academic-store";
import { dayOf } from "@/lib/academic-rules";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/attendance")({
  head: () => ({
    meta: [{ title: "Student Attendance — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: AttendancePage,
});

const STYLE: Record<Mark, string> = {
  P: "bg-success text-background",
  L: "bg-brand text-brand-foreground",
  A: "bg-destructive text-destructive-foreground",
};
const LABEL: Record<Mark, string> = { P: "Present", L: "Late", A: "Absent" };

function AttendancePage() {
  const pick = useClassPicker();
  const [term, setTerm] = useState<string>(TERMS[0]),
    [date, setDate] = useState(today());
  const students = useClassStudents(pick.cls, pick.sec);
  const key = `${classKey(pick.cls, pick.sec)}|${date}`;
  // The class and date whose register the server holds. Nothing else may read "Saved".
  const [savedKey, setSavedKey] = useState("");
  const saved = savedKey === key;
  const [special, setSpecial] = useState(false);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  useEffect(() => {
    let alive = true;
    void fetchRegister(pick.cls, pick.sec, date).then((m) => {
      if (!alive) return;
      setMarks(m ?? {});
      setSavedKey(m && Object.keys(m).length ? key : "");
    });
    return () => {
      alive = false;
    };
  }, [key, pick.cls, pick.sec, date]);
  const st = attendanceStats(marks);
  const all = (m: Mark) => setMarks(Object.fromEntries(students.map((s) => [s.id, m])));
  const save = async () => {
    const res = await saveRegister(pick.cls, pick.sec, date, special, marks);
    if (!res.ok) return void toast.error(res.message);
    setSavedKey(key);
    const n = autoComplete(date, { attendanceTaken: true });
    toast.success(`Attendance saved — ${st.pct}% present${n ? " · My Day task done" : ""}`);
  };
  return (
    <AcademicsPage
      title="Student Attendance"
      subtitle="Tap a student to mark present, late or absent."
    >
      <Card>
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <FilterSelect
              value={term}
              onChange={setTerm}
              options={TERMS}
              placeholder="Select term"
            />
            <DateField label="" value={date} onChange={setDate} />
          </div>
          {!dayOf(date) && (
            <label className="flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-sm text-primary">
              <input
                type="checkbox"
                checked={special}
                onChange={(e) => setSpecial(e.target.checked)}
                className="size-4 accent-brand"
              />{" "}
              Weekend — this is a special class day, allow attendance
            </label>
          )}
          {pick.ui}
        </div>
      </Card>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <StatCard icon={UserCheck} label="Present" value={String(st.p)} tone="success" />
            <StatCard icon={Clock} label="Late" value={String(st.l)} tone="brand" />
            <StatCard icon={UserX} label="Absent" value={String(st.a)} tone="danger" />
            <StatCard
              icon={CheckCheck}
              label="Attendance"
              value={`${st.pct}%`}
              sub={saved ? "Saved" : "Not saved yet"}
            />
          </div>
          <Card
            title={`${pick.cls} - ${pick.sec} · ${students.length} students`}
            action={
              <div className="flex gap-1">
                <GhostBtn tone="success" onClick={() => all("P")}>
                  All present
                </GhostBtn>
                <GhostBtn
                  onClick={() =>
                    setMarks((x) => Object.fromEntries(students.map((s) => [s.id, x[s.id] ?? "P"])))
                  }
                >
                  Rest present
                </GhostBtn>
                <GhostBtn onClick={() => setMarks({})}>Clear</GhostBtn>
              </div>
            }
          >
            {!students.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No active students in this class.
              </p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {students.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border px-3 py-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-primary">
                        {fullName(s)}
                      </span>
                      <span className="text-xs text-muted-foreground">{s.id}</span>
                    </span>
                    <span
                      className="flex gap-1"
                      role="group"
                      aria-label={`Attendance for ${fullName(s)}`}
                    >
                      {(["P", "L", "A"] as Mark[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          title={LABEL[m]}
                          aria-pressed={marks[s.id] === m}
                          onClick={() => setMarks((x) => ({ ...x, [s.id]: m }))}
                          className={`size-10 rounded-xl text-sm font-bold transition ${marks[s.id] === m ? STYLE[m] : "bg-muted text-muted-foreground hover:bg-muted/70"}`}
                        >
                          {m}
                        </button>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4">
              <button
                type="button"
                onClick={save}
                className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
              >
                Save attendance
              </button>
            </div>
          </Card>
        </>
      )}
    </AcademicsPage>
  );
}
