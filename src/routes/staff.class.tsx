import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, PageHeader, Pill } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { useEmployeeCtx } from "@/components/app/context";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { hr, useHR } from "@/lib/hr-store";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";
import { fullName, useStudents } from "@/lib/student-store";

export const Route = createFileRoute("/staff/class")({
  head: () => ({ meta: [{ title: "My Class — ROOH Staff Workspace" }] }),
  component: () => (
    <RequirePerm perm="class.manage">
      <MyClass />
    </RequirePerm>
  ),
});

const MARKS = [
  ["P", "Present", "success"],
  ["L", "Late", "brand"],
  ["A", "Absent", "danger"],
] as const;

function MyClass() {
  const e = useEmployeeCtx();
  const cls = e.assignedClass ?? "Grade 4-A";
  // The class list comes from the student records of this class (Active students, in roll order).
  const students = useStudents((st) => st.students);
  const roster = students
    .filter((st) => st.className === cls && st.status === "Active")
    .map((st, i) => ({ id: st.id, name: fullName(st), roll: i + 1 }));
  const date = today();
  const marks = useHR((s) => s.classAttendance[`${cls}|${date}`] ?? {});
  const homework = useHR((s) => s.homework[cls] ?? []);
  const [subject, setSubject] = useState("English");
  const [title, setTitle] = useState("");
  const counts = { P: 0, L: 0, A: 0 } as Record<"P" | "L" | "A", number>;
  Object.values(marks).forEach((m) => counts[m]++);

  return (
    <div className="space-y-5">
      <PageHeader title={`My class · ${cls}`} subtitle={`${roster.length} students`} />
      <Tabs defaultValue="attendance">
        <TabsList className="grid h-11 w-full grid-cols-2 rounded-xl sm:w-80">
          <TabsTrigger value="attendance" className="rounded-lg">
            Attendance
          </TabsTrigger>
          <TabsTrigger value="homework" className="rounded-lg">
            Homework
          </TabsTrigger>
        </TabsList>

        <TabsContent value="attendance" className="mt-4 space-y-4">
          <Card
            title={`Today · ${fmtDate(date)}`}
            action={
              <Button
                size="sm"
                variant="outline"
                className="rounded-lg"
                onClick={() => {
                  roster.forEach((s) => !marks[s.id] && hr.markClass(cls, date, s.id, "P"));
                  toast.success("Unmarked students set to present");
                }}
              >
                Mark rest present
              </Button>
            }
          >
            <div className="mb-3 flex gap-2">
              <Pill tone="success">{counts.P} present</Pill>
              <Pill tone="brand">{counts.L} late</Pill>
              <Pill tone="danger">{counts.A} absent</Pill>
              <Pill>{roster.length - Object.keys(marks).length} not marked</Pill>
            </div>
            <div className="divide-y">
              {roster.map((s) => (
                <div key={s.id} className="flex items-center gap-3 py-2.5">
                  <span className="w-6 text-xs text-muted-foreground">{s.roll}</span>
                  <p className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</p>
                  <div className="flex gap-1">
                    {MARKS.map(([k, , tone]) => (
                      <button
                        key={k}
                        onClick={() => hr.markClass(cls, date, s.id, k)}
                        className={`grid size-9 place-items-center rounded-lg border text-xs font-bold transition ${marks[s.id] === k ? (tone === "success" ? "border-success bg-success text-primary-foreground" : tone === "brand" ? "border-brand bg-brand text-brand-foreground" : "border-destructive bg-destructive text-destructive-foreground") : "text-muted-foreground"}`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="homework" className="mt-4 space-y-4">
          <Card title="Give homework">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={subject}
                onChange={(ev) => setSubject(ev.target.value)}
                placeholder="Subject"
                className="h-11 rounded-xl sm:w-40"
              />
              <Input
                value={title}
                onChange={(ev) => setTitle(ev.target.value)}
                placeholder="Homework details…"
                className="h-11 flex-1 rounded-xl"
              />
              <Button
                disabled={!title.trim()}
                onClick={() => {
                  hr.addHomework(cls, { date, subject, title: title.trim() });
                  setTitle("");
                  toast.success("Homework posted for guardians");
                }}
                className="h-11 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
              >
                Post
              </Button>
            </div>
          </Card>
          <Card title="Posted homework">
            <div className="divide-y">
              {homework.map((h) => (
                <div key={h.id} className="flex items-start justify-between gap-3 py-3">
                  <div>
                    <p className="text-xs font-semibold text-brand">{h.subject}</p>
                    <p className="text-sm">{h.title}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(h.date)}</span>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
