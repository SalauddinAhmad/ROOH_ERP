// Shared UI for the Daily Task pages.
import { useState } from "react";
import { toast } from "sonner";
import { ClipboardCheck, ListChecks, Star, Trash2 } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "./ui";
import { DataTable, GhostBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { EmpCell, HRPage } from "./hr-ui";
import { ServerState } from "./settings-ui";
import { btn, HRData, lbl, Sel, staffName, staffOptions, Txt, useSave } from "./talent-shared";
import { useEmployee } from "@/lib/session";
import { fmtDate } from "@/lib/portal-data";
import { refreshMyTasks, talent, useMyTasks } from "@/lib/talent-client";
import { TASK_STATUS, type TalentData, type TalentStaff, type Task } from "@/lib/talent-rules";
import { today } from "@/lib/dates";

function TaskTable({
  rows,
  staff,
  manage,
}: {
  rows: Task[];
  staff: TalentStaff[];
  manage?: boolean;
}) {
  const name = staffName(staff),
    { busy, save } = useSave();
  return (
    <DataTable
      rowKey={(t) => t.id}
      rows={rows}
      empty="No task"
      cols={[
        {
          label: "Task",
          cell: (t) => (
            <span>
              <b className="text-primary">{t.task}</b>
              {t.remark && <span className="block text-xs text-muted-foreground">{t.remark}</span>}
              {t.doneNote && <span className="block text-xs text-success">✓ {t.doneNote}</span>}
            </span>
          ),
          primary: true,
        },
        ...(manage
          ? [
              { label: "Employee", cell: (t: Task) => <EmpCell e={name(t.empId)} /> },
              {
                label: "Designation",
                cell: (t: Task) => staff.find((e) => e.id === t.empId)?.designation || "—",
              },
            ]
          : []),
        { label: "Given", cell: (t) => `${fmtDate(t.date)} · ${name(t.assignedBy).name}` },
        {
          label: "Due",
          cell: (t) => (
            <span
              className={
                t.status !== "Done" && t.due < today() ? "font-semibold text-destructive" : ""
              }
            >
              {fmtDate(t.due)}
            </span>
          ),
        },
        {
          label: "Priority",
          cell: (t) => (
            <Pill tone={t.priority === "High" ? "danger" : "neutral"}>{t.priority}</Pill>
          ),
        },
        {
          label: "Status",
          cell: (t) => (
            <select
              value={t.status}
              aria-label="Task status"
              disabled={busy}
              onChange={(e) => {
                const s = e.target.value as Task["status"];
                const note =
                  s === "Done" && !manage
                    ? (window.prompt("What was done? (optional)") ?? "").slice(0, 200)
                    : "";
                void save(() => talent.setTask(t.id, s, note, !manage), "Task updated");
              }}
              className={`${inputCls} w-36`}
            >
              {TASK_STATUS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          ),
        },
        ...(manage
          ? [
              {
                label: "Action",
                cell: (t: Task) => (
                  <button
                    type="button"
                    aria-label="Delete task"
                    onClick={() =>
                      confirm(`Delete task ${t.id}?`) &&
                      void save(() => talent.removeTask(t.id), "Deleted")
                    }
                    className="grid size-10 place-items-center rounded-xl text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="size-4" />
                  </button>
                ),
              },
            ]
          : []),
      ]}
    />
  );
}

export function AddTaskPage() {
  return (
    <HRPage
      title="Add Task"
      subtitle="Give a daily task to any staff member; they see it in Task View."
    >
      <HRData>{(data) => <AddTask data={data} />}</HRData>
    </HRPage>
  );
}

function AddTask({ data }: { data: TalentData }) {
  const { busy, save } = useSave();
  const [emp, setEmp] = useState(""),
    [date, setDate] = useState(today()),
    [due, setDue] = useState(today()),
    [task, setTask] = useState(""),
    [remark, setRemark] = useState(""),
    [prio, setPrio] = useState<"Normal" | "High">("Normal");
  const e = data.staff.find((x) => x.id === emp);
  const submit = async () => {
    if (!emp || !task.trim()) return void toast.error("Choose an employee and write the task");
    const saved = await save(
      () =>
        talent.addTask({
          assigneeId: emp,
          date,
          due,
          task: task.trim(),
          remark: remark.trim(),
          priority: prio,
        }),
      `Task given to ${e?.name}`,
    );
    if (!saved) return;
    setTask("");
    setRemark("");
  };
  return (
    <>
      <Card title="New task">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Sel
              label="Name *"
              value={emp}
              onChange={setEmp}
              options={staffOptions(data.staff)}
              placeholder="Select employee"
            />
            <label className={lbl}>
              Designation
              <input value={e?.designation ?? ""} readOnly className={`${inputCls} bg-muted`} />
            </label>
            <Sel
              label="Priority"
              value={prio}
              onChange={(v) => setPrio((v || "Normal") as "Normal" | "High")}
              options={["Normal", "High"]}
            />
            <DateField label="Create date" value={date} onChange={setDate} />
            <DateField label="Due date" value={due} onChange={setDue} />
          </div>
          <Txt label="Task *" value={task} onChange={setTask} max={200} />
          <Txt label="Remark" value={remark} onChange={setRemark} max={200} />
          <button type="button" onClick={() => void submit()} disabled={busy} className={btn}>
            Add task
          </button>
        </div>
      </Card>
      <Card title="Recently given">
        <TaskTable rows={data.tasks.slice(0, 8)} staff={data.staff} manage />
      </Card>
    </>
  );
}

/** Every employee's own tasks, so it does not need the HR permission. */
export function TaskViewPage() {
  const me = useEmployee(),
    { data, failed } = useMyTasks();
  // Only this person's rows, even if the memory still holds an earlier login's answer.
  const mine = data && me ? data.tasks.filter((t) => t.empId === me.id) : [];
  const open = mine.filter((t) => t.status !== "Done");
  return (
    <div className="space-y-5">
      <PageHeader
        title="Task View"
        subtitle="Your tasks — update progress and mark done when finished."
      />
      {!data ? (
        <ServerState failed={failed} onRetry={() => void refreshMyTasks()} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              icon={ListChecks}
              label="Open tasks"
              value={String(open.length)}
              tone="brand"
            />
            <StatCard
              icon={ClipboardCheck}
              label="Done"
              value={String(mine.length - open.length)}
              tone="success"
            />
            <StatCard
              icon={Star}
              label="Overdue"
              value={String(open.filter((t) => t.due < today()).length)}
              tone="danger"
            />
          </div>
          <Card title="My tasks">
            <TaskTable rows={mine} staff={data.staff} />
          </Card>
        </>
      )}
    </div>
  );
}

export function TaskManagementPage() {
  return (
    <HRPage
      title="Task Management"
      subtitle="Filter tasks by employee and date to follow up on progress."
    >
      <HRData>{(data) => <TaskManagement data={data} />}</HRData>
    </HRPage>
  );
}

function TaskManagement({ data }: { data: TalentData }) {
  const tasks = data.tasks;
  const [emp, setEmp] = useState(""),
    [date, setDate] = useState(""),
    [status, setStatus] = useState("");
  const rows = tasks.filter(
    (t) =>
      (!emp || t.empId === emp) && (!date || t.date === date) && (!status || t.status === status),
  );
  const done = rows.filter((t) => t.status === "Done").length;
  return (
    <>
      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          <Sel
            label="Employee"
            value={emp}
            onChange={setEmp}
            options={staffOptions(data.staff)}
            placeholder="All employees"
          />
          <DateField label="Date" value={date} onChange={setDate} />
          <Sel
            label="Status"
            value={status}
            onChange={setStatus}
            options={TASK_STATUS}
            placeholder="All status"
          />
          <div className="flex items-end">
            <GhostBtn
              onClick={() => {
                setEmp("");
                setDate("");
                setStatus("");
              }}
            >
              Clear filter
            </GhostBtn>
          </div>
        </div>
      </Card>
      <Card
        title={`Tasks (${rows.length})`}
        action={
          <span className="text-sm text-muted-foreground">
            Completed{" "}
            <b className="text-brand">
              {rows.length ? Math.round((done / rows.length) * 100) : 0}%
            </b>
          </span>
        }
      >
        <TaskTable rows={rows} staff={data.staff} manage />
      </Card>
    </>
  );
}
