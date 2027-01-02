import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Card } from "@/components/app/ui";
import {
  AcademicsPage,
  PickFirst,
  useClassPicker,
  useSubjects,
  useTeacherName,
  useTeachers,
} from "@/components/app/academics-ui";
import { GhostBtn, PrintBtn } from "@/components/app/forms";
import { DAYS, classKey, type Day, type Slot } from "@/lib/academic-store";
import { academicSetup, useAcademics } from "@/lib/academic-setup-client";
import { teacherClash } from "@/lib/academic-setup-rules";

export const Route = createFileRoute("/staff/academics/class-routine")({
  head: () => ({
    meta: [{ title: "Class Routine — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ClassRoutinePage,
});

const cellCls = "h-9 w-full rounded-lg border bg-background px-2 text-xs";

function ClassRoutinePage() {
  const pick = useClassPicker();
  const periods = useAcademics((s) => s.periods);
  const routine = useAcademics((s) => s.routine);
  const subjects = useSubjects(pick.cls);
  const teachers = useTeachers();
  const tName = useTeacherName();
  const [editing, setEditing] = useState(false);
  const key = classKey(pick.cls, pick.sec);
  const slotsOf = (d: Day): Slot[] =>
    periods.map((_, i) => routine[key]?.[d]?.[i] ?? { subject: "", teacherId: "" });
  const show = async (write: Promise<string | null>) => {
    const err = await write;
    if (err) toast.error(err);
  };
  const setSlot = (d: Day, i: number, patch: Partial<Slot>) => {
    const period = periods[i];
    if (!period) return;
    if (patch.teacherId) {
      const clash = teacherClash(routine, key, d, i, patch.teacherId);
      if (clash)
        return void toast.error(
          `${tName(patch.teacherId)} already teaches ${clash} in this period`,
        );
    }
    void show(
      academicSetup.saveRoutineSlot({
        className: pick.cls,
        section: pick.sec,
        day: d,
        period: period.no,
        ...patch,
      }),
    );
  };
  return (
    <AcademicsPage
      title="Class Routine"
      subtitle="Weekly timetable for each class: subject and teacher per period."
      action={
        pick.ready ? (
          <div className="flex gap-2">
            <GhostBtn onClick={() => setEditing((e) => !e)}>
              {editing ? "Done editing" : "Edit routine"}
            </GhostBtn>
            <PrintBtn />
          </div>
        ) : undefined
      }
    >
      <Card>
        <div className="print:hidden">{pick.ui}</div>
      </Card>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <Card
          title={`${pick.cls} - ${pick.sec} · weekly routine`}
          action={
            editing ? (
              <GhostBtn onClick={() => void show(academicSetup.addPeriod())}>
                <Plus className="inline size-4" /> Add Period
              </GhostBtn>
            ) : undefined
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-separate border-spacing-1.5 text-sm">
              <thead>
                <tr>
                  <th className="w-24" />
                  {periods.map((p) => (
                    <th
                      key={p.no}
                      className="rounded-xl bg-primary px-2 py-2 text-xs font-semibold text-primary-foreground"
                    >
                      <span className="block">
                        {p.no}
                        {["st", "nd", "rd"][p.no - 1] ?? "th"} Period
                      </span>
                      {editing ? (
                        <span className="mt-1 flex gap-1">
                          <input
                            key={`start-${p.start}`}
                            type="time"
                            defaultValue={p.start}
                            onBlur={async (e) => {
                              const box = e.target;
                              if (box.value === p.start) return;
                              const err = await academicSetup.updatePeriod(p.no, {
                                start: box.value,
                              });
                              if (!err) return;
                              toast.error(err);
                              box.value = p.start;
                            }}
                            className="w-full rounded bg-background px-1 text-foreground"
                            aria-label="Start"
                          />
                          <input
                            key={`end-${p.end}`}
                            type="time"
                            defaultValue={p.end}
                            onBlur={async (e) => {
                              const box = e.target;
                              if (box.value === p.end) return;
                              const err = await academicSetup.updatePeriod(p.no, {
                                end: box.value,
                              });
                              if (!err) return;
                              toast.error(err);
                              box.value = p.end;
                            }}
                            className="w-full rounded bg-background px-1 text-foreground"
                            aria-label="End"
                          />
                        </span>
                      ) : (
                        <span className="font-normal opacity-75">
                          {p.start}–{p.end}
                        </span>
                      )}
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
                    {slotsOf(d).map((s, i) => (
                      <td
                        key={i}
                        className={`rounded-xl border p-2 align-top ${s.subject ? "bg-card" : "bg-muted/40"}`}
                      >
                        {editing ? (
                          <div className="space-y-1">
                            <select
                              value={s.subject}
                              onChange={(e) => setSlot(d, i, { subject: e.target.value })}
                              className={cellCls}
                              aria-label={`${d} period ${i + 1} subject`}
                            >
                              <option value="">Free</option>
                              {subjects.map((x) => (
                                <option key={x}>{x}</option>
                              ))}
                            </select>
                            <select
                              value={s.teacherId}
                              onChange={(e) => setSlot(d, i, { teacherId: e.target.value })}
                              className={cellCls}
                              aria-label={`${d} period ${i + 1} teacher`}
                            >
                              <option value="">No teacher</option>
                              {teachers.map((t) => (
                                <option key={t.value} value={t.value}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <>
                            <p className="font-semibold text-primary">{s.subject || "Free"}</p>
                            <p className="text-xs text-muted-foreground">
                              {s.teacherId ? tName(s.teacherId) : ""}
                            </p>
                          </>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editing && (
            <p className="mt-3 text-xs text-muted-foreground">
              Changes save instantly. A teacher can’t be placed in two classes in the same period.
            </p>
          )}
        </Card>
      )}
    </AcademicsPage>
  );
}
