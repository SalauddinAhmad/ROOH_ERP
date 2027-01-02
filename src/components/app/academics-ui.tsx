// Shared building blocks for every Academics page (one pattern, see docs/design-guide.md).
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { ClipboardCheck, Pencil, Trash2, Users } from "lucide-react";
import { ModulePage } from "./ModulePage";
import { Card, Pill, StatCard } from "./ui";
import {
  ConfirmBox,
  DataTable,
  Field,
  FilterSelect,
  GhostBtn,
  SelectField,
  SubmitBtn,
  TextArea,
  confirmSchema,
  inputCls,
  parseForm,
  v,
} from "./forms";
import { useEmployeeCtx } from "./context";
import {
  CLASSES,
  SECTIONS_LIST,
  fullName,
  useStudents,
  type StudentRec,
} from "@/lib/student-store";
import { useHR } from "@/lib/hr-store";
import { archiveTask, fetchTasks, saveTask, setTaskMarks } from "@/lib/academic-tasks-client";
import {
  CT_TITLES,
  SCHOOL_TYPES,
  TERMS,
  classesOfType,
  type Task,
  type TaskKind,
  type Term,
} from "@/lib/academic-store";
import { useAcademics } from "@/lib/academic-setup-client";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export function AcademicsPage(props: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ModulePage perm="module.academics" section="academics" sectionLabel="Academics" {...props} />
  );
}

/** School type → class → section filter used across the section. */
export function useClassPicker(init?: { cls?: string; sec?: string }) {
  const [type, setType] = useState(""),
    [cls, setCls] = useState(init?.cls ?? ""),
    [sec, setSec] = useState(init?.sec ?? "");
  const ui = (
    <div className="grid gap-2 sm:grid-cols-3">
      <FilterSelect
        value={type}
        onChange={(t) => {
          setType(t);
          setCls("");
        }}
        options={SCHOOL_TYPES}
        placeholder="All school types"
      />
      <FilterSelect
        value={cls}
        onChange={setCls}
        options={classesOfType(type)}
        placeholder="Select class"
      />
      <FilterSelect
        value={sec}
        onChange={setSec}
        options={SECTIONS_LIST}
        placeholder="Select section"
      />
    </div>
  );
  return { cls, sec, ui, ready: Boolean(cls && sec) };
}

export function useClassStudents(cls: string, sec: string): StudentRec[] {
  const all = useStudents((s) => s.students);
  return useMemo(
    () =>
      all
        .filter((s) => s.status === "Active" && s.className === cls && (!sec || s.section === sec))
        .sort((a, b) => a.id.localeCompare(b.id)),
    [all, cls, sec],
  );
}
export function useTeachers() {
  const emps = useHR((s) => s.employees);
  return useMemo(
    () =>
      emps
        .filter((e) => e.employeeType === "Academic" || e.role === "teacher")
        .map((e) => ({ value: e.id, label: `${e.name} (${e.id})` })),
    [emps],
  );
}
export function useTeacherName() {
  const emps = useHR((s) => s.employees);
  return (id: string) => emps.find((e) => e.id === id)?.name ?? (id || "—");
}
export function useSubjects(cls: string) {
  const subs = useAcademics((s) => s.subjects);
  return useMemo(
    () => subs.filter((x) => x.approved && x.className === cls).map((x) => x.name),
    [subs, cls],
  );
}

export function PickFirst({ what = "a class and section" }: { what?: string }) {
  return (
    <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
      Choose {what} to begin.
    </p>
  );
}

/** Big friendly roster of students, used for attendance, extra class and groups. */
export function StudentChips({
  students,
  selected,
  onToggle,
}: {
  students: StudentRec[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  if (!students.length)
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No active students in this class.
      </p>
    );
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {students.map((s) => {
        const on = selected.includes(s.id);
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onToggle(s.id)}
            aria-pressed={on}
            className={`flex min-h-12 items-center gap-3 rounded-2xl border px-3 text-left text-sm transition ${on ? "border-brand bg-brand/10" : "hover:bg-muted"}`}
          >
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${on ? "bg-brand text-brand-foreground" : "bg-muted text-primary"}`}
            >
              {s.firstName[0]}
              {s.lastName[0]}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-primary">{fullName(s)}</span>
              <span className="text-xs text-muted-foreground">{s.id}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- Home Work / Class Work / Class Test / Term Project ----------
const COPY: Record<TaskKind, { noun: string; marks: boolean; desc: string }> = {
  "Home Work": {
    noun: "home work",
    marks: true,
    desc: "Give home work and record each student's marks.",
  },
  "Class Work": {
    noun: "class work",
    marks: true,
    desc: "Record what was done in class and the marks.",
  },
  "Class Test": {
    noun: "class test",
    marks: true,
    desc: "CT-1, CT-2… marks that count in the term result.",
  },
  "Term Project": {
    noun: "term project",
    marks: true,
    desc: "Term projects with due date and marks.",
  },
};

export function TaskPage({ kind }: { kind: TaskKind }) {
  const me = useEmployeeCtx();
  const c = COPY[kind];
  const pick = useClassPicker();
  const [term, setTerm] = useState<string>(TERMS[0]);
  const subjects = useSubjects(pick.cls);
  const [rows, setRows] = useState<Task[] | null>(null);
  const reload = useCallback(() => {
    if (!pick.cls || !pick.sec) return setRows(null);
    void fetchTasks(pick.cls, pick.sec).then(setRows);
  }, [pick.cls, pick.sec]);
  useEffect(() => {
    reload();
  }, [reload]);
  const tasks = (rows ?? []).filter((t) => t.kind === kind && t.term === term);
  const [edit, setEdit] = useState<Task | null>(null);
  const [marking, setMarking] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const schema = z.object({
    date: v.date(),
    subject: v.req(60),
    title: kind === "Class Test" ? v.oneOf(CT_TITLES) : v.req(120),
    details: v.opt(1000),
    fullMarks: z.coerce.number().int().min(1, "must be at least 1").max(200, "must be 200 or less"),
    confirm: confirmSchema,
  });
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!pick.ready) return void toast.error("Choose class and section first");
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (!subjects.includes(d.subject)) return void toast.error("Pick a subject of this class");
    const res = await saveTask({
      id: edit?.id,
      kind,
      term: term as Term,
      date: d.date,
      className: pick.cls,
      section: pick.sec,
      subject: d.subject,
      title: d.title,
      details: d.details,
      fullMarks: d.fullMarks,
      by: edit?.by ?? me.name,
    });
    if (!res.ok) return void toast.error(res.message);
    toast.success(edit ? "Updated" : `${kind} added`);
    setEdit(null);
    setKey((k) => k + 1);
    reload();
  };
  const markTask = tasks.find((t) => t.id === marking);
  return (
    <AcademicsPage title={kind} subtitle={c.desc}>
      <Card>
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <FilterSelect
              value={term}
              onChange={setTerm}
              options={TERMS}
              placeholder="Select term"
            />
          </div>
          {pick.ui}
        </div>
      </Card>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card title={edit ? `Edit ${c.noun}` : `Add ${c.noun}`}>
            <form
              key={`${key}-${edit?.id ?? "new"}`}
              onSubmit={save}
              noValidate
              className="space-y-4"
            >
              <Field
                label="Date"
                name="date"
                type="date"
                required
                defaultValue={edit?.date ?? today()}
              />
              <SelectField
                label="Subject"
                name="subject"
                required
                options={subjects}
                defaultValue={edit?.subject}
              />
              {kind === "Class Test" ? (
                <SelectField
                  label="Class Test Title"
                  name="title"
                  required
                  options={CT_TITLES}
                  defaultValue={edit?.title}
                />
              ) : (
                <Field
                  label="Title"
                  name="title"
                  required
                  defaultValue={edit?.title}
                  placeholder="e.g. Fractions — Exercise 4.2"
                />
              )}
              <TextArea label="Details" name="details" defaultValue={edit?.details ?? ""} />
              <Field
                label="Full marks"
                name="fullMarks"
                type="number"
                min={1}
                max={200}
                required
                defaultValue={edit?.fullMarks ?? 10}
              />
              <ConfirmBox />
              <div className="flex gap-2">
                <SubmitBtn>{edit ? "Save" : `Add ${kind}`}</SubmitBtn>
                {edit && <GhostBtn onClick={() => setEdit(null)}>Cancel</GhostBtn>}
              </div>
            </form>
          </Card>
          <Card title={`${kind} list (${tasks.length})`} className="lg:col-span-2">
            <DataTable
              rowKey={(t) => t.id}
              rows={tasks}
              empty={`No ${c.noun} yet for this class`}
              cols={[
                { label: "Date", cell: (t) => fmtDate(t.date) },
                {
                  label: "Title",
                  cell: (t) => (
                    <span>
                      <b className="text-primary">{t.title}</b>
                      <span className="block text-xs text-muted-foreground">{t.subject}</span>
                    </span>
                  ),
                  primary: true,
                },
                {
                  label: "Marked",
                  cell: (t) => (
                    <Pill tone={Object.keys(t.marks).length ? "success" : "neutral"}>
                      {Object.keys(t.marks).length} students
                    </Pill>
                  ),
                },
                {
                  label: "Action",
                  cell: (t) => (
                    <div className="flex gap-1">
                      <GhostBtn tone="success" onClick={() => setMarking(t.id)}>
                        <ClipboardCheck className="inline size-4" /> Marks
                      </GhostBtn>
                      <GhostBtn onClick={() => setEdit(t)}>
                        <Pencil className="inline size-4" />
                      </GhostBtn>
                      <GhostBtn
                        tone="danger"
                        onClick={async () => {
                          if (!confirm("Delete this work and its marks?")) return;
                          const res = await archiveTask(t.id);
                          if (!res.ok) return void toast.error(res.message);
                          toast.success("Removed");
                          reload();
                        }}
                      >
                        <Trash2 className="inline size-4" />
                      </GhostBtn>
                    </div>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      )}
      {markTask && (
        <MarkSheet
          key={markTask.id}
          task={markTask}
          onClose={() => setMarking(null)}
          onSaved={reload}
        />
      )}
    </AcademicsPage>
  );
}

function MarkSheet({
  task,
  onClose,
  onSaved,
}: {
  task: Task;
  onClose: () => void;
  onSaved: () => void;
}) {
  const students = useClassStudents(task.className, task.section);
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(task.marks).map(([k, n]) => [k, String(n)])),
  );
  const save = async () => {
    const out: Record<string, number> = {};
    for (const [id, raw] of Object.entries(marks)) {
      if (raw.trim() === "") continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > task.fullMarks)
        return void toast.error(`Marks must be between 0 and ${task.fullMarks}`);
      out[id] = n;
    }
    const res = await setTaskMarks(task.id, out);
    if (!res.ok) return void toast.error(res.message);
    toast.success("Marks saved");
    onSaved();
    onClose();
  };
  const vals = Object.values(marks)
    .filter((x) => x.trim() !== "")
    .map(Number);
  const avg = vals.length
    ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
    : 0;
  return (
    <Card
      title={`Marks — ${task.title} · ${task.subject} (out of ${task.fullMarks})`}
      action={<GhostBtn onClick={onClose}>Close</GhostBtn>}
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="Students" value={String(students.length)} />
        <StatCard icon={ClipboardCheck} label="Marked" value={String(vals.length)} tone="success" />
        <StatCard icon={ClipboardCheck} label="Class average" value={String(avg)} tone="brand" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {students.map((s) => (
          <label
            key={s.id}
            className="flex items-center justify-between gap-3 rounded-2xl border px-3 py-2 text-sm"
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold text-primary">{fullName(s)}</span>
              <span className="text-xs text-muted-foreground">{s.id}</span>
            </span>
            <input
              inputMode="decimal"
              value={marks[s.id] ?? ""}
              onChange={(e) => setMarks((m) => ({ ...m, [s.id]: e.target.value.slice(0, 5) }))}
              aria-label={`Marks for ${fullName(s)}`}
              className={`${inputCls} w-24 text-center`}
            />
          </label>
        ))}
      </div>
      <div className="mt-4">
        <button
          type="button"
          onClick={save}
          className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
        >
          Save marks
        </button>
      </div>
    </Card>
  );
}

export { CLASSES, SECTIONS_LIST };
