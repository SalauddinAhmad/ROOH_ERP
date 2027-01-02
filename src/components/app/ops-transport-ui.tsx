// Transport routes and who rides them.
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Boxes, Bus, Plus } from "lucide-react";
import { Card, Pill, StatCard } from "./ui";
import { DataTable, FilterSelect, GhostBtn, inputCls } from "./forms";
import { empOptions } from "./hr-ui";
import { StudentIdLink } from "./StudentId";
import { Sel, Txt, btn, lbl, ok } from "./finance-ui";
import { OpsPage, RowActions, addBtn, useEmpName } from "./ops-shared";
import { useEmployee } from "@/lib/session";
import { useHR } from "@/lib/hr-store";
import { fullName, useStudents } from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";
import { ops, useOps } from "@/lib/ops-store";

// ===================== Transport =====================
export function MakeRoutePage() {
  const me = useEmployee(),
    emps = useHR((s) => s.employees),
    routes = useOps((s) => s.routes),
    members = useOps((s) => s.members),
    nm = useEmpName();
  const blank = {
    name: "",
    description: "",
    start: "",
    end: "",
    pickup: "07:00",
    drop: "14:00",
    supervisorId: "",
    checkpoints: [] as string[],
    capacity: 30,
  };
  const [f, setF] = useState<typeof blank & { id?: string }>(blank),
    [cp, setCp] = useState("");
  const up = (k: keyof typeof blank) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    if (me && ok(ops.saveRoute({ ...f, name: f.name.trim() }, me.id), "Route saved")) setF(blank);
  };
  return (
    <OpsPage
      title="Make Route"
      subtitle="School transport routes with times, supervisor, seats and checkpoints."
    >
      <Card title={f.id ? `Edit ${f.id}` : "New route"}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Txt label="Route name *" value={f.name} onChange={up("name")} max={60} />
            <Txt label="Description" value={f.description} onChange={up("description")} />
            <Txt label="Start address *" value={f.start} onChange={up("start")} />
            <Txt label="End address *" value={f.end} onChange={up("end")} />
            <Txt label="Pick-up time *" type="time" value={f.pickup} onChange={up("pickup")} />
            <Txt label="Drop-off time *" type="time" value={f.drop} onChange={up("drop")} />
            <Sel
              label="Supervisor"
              value={f.supervisorId}
              onChange={up("supervisorId")}
              options={empOptions(emps)}
              placeholder="-- Select supervisor --"
            />
            <Txt
              label="Seat capacity *"
              type="number"
              value={String(f.capacity || "")}
              onChange={(v) =>
                setF((x) => ({ ...x, capacity: Math.max(0, Math.floor(Number(v) || 0)) }))
              }
              max={3}
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">
              Checkpoints (in order)
            </p>
            <div className="flex flex-wrap gap-2">
              {f.checkpoints.map((c, i) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-sm"
                >
                  <b>{i + 1}.</b> {c}
                  <button
                    type="button"
                    aria-label={`Remove ${c}`}
                    onClick={() =>
                      setF((x) => ({ ...x, checkpoints: x.checkpoints.filter((y) => y !== c) }))
                    }
                    className="ml-1 text-destructive"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                value={cp}
                onChange={(e) => setCp(e.target.value.slice(0, 50))}
                placeholder="Add checkpoint"
                aria-label="Checkpoint"
                className={`${inputCls} max-w-xs`}
              />
              <button
                type="button"
                onClick={() => {
                  const c = cp.trim();
                  if (!c || f.checkpoints.includes(c)) return;
                  setF((x) => ({ ...x, checkpoints: [...x.checkpoints, c].slice(0, 30) }));
                  setCp("");
                }}
                className={addBtn}
              >
                <Plus className="size-4" />
                Add more checkpoint
              </button>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={save} className={btn}>
              Save route
            </button>
            {f.id && <GhostBtn onClick={() => setF(blank)}>Cancel edit</GhostBtn>}
          </div>
        </div>
      </Card>
      <Card title={`Routes (${routes.length})`}>
        <DataTable
          rowKey={(r) => r.id}
          rows={routes}
          cols={[
            {
              label: "Route",
              cell: (r) => (
                <span>
                  <b className="text-primary">{r.name}</b>
                  <span className="block text-xs text-muted-foreground">
                    {r.start} → {r.end}
                  </span>
                </span>
              ),
              primary: true,
            },
            { label: "Times", cell: (r) => `${r.pickup} / ${r.drop}` },
            { label: "Supervisor", cell: (r) => nm(r.supervisorId) },
            { label: "Checkpoints", cell: (r) => r.checkpoints.join(" → ") || "—" },
            {
              label: "Seats",
              cell: (r) => {
                const n = members.filter((m) => m.routeId === r.id).length;
                return (
                  <Pill tone={n >= r.capacity ? "danger" : "success"}>
                    {n}/{r.capacity}
                  </Pill>
                );
              },
            },
            {
              label: "",
              cell: (r) => (
                <RowActions
                  name={r.name}
                  onEdit={() => {
                    setF({ ...r });
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onDelete={() => {
                    if (me && ok(ops.removeRoute(r.id, me.id), "Route deleted") && f.id === r.id)
                      setF(blank);
                  }}
                />
              ),
            },
          ]}
        />
      </Card>
    </OpsPage>
  );
}
export function AssignRoutePage() {
  const me = useEmployee(),
    emps = useHR((s) => s.employees),
    students = useStudents((s) => s.students),
    routes = useOps((s) => s.routes),
    members = useOps((s) => s.members);
  const [kind, setKind] = useState<"Student" | "Employee">("Student"),
    [person, setPerson] = useState(""),
    [routeId, setRoute] = useState(""),
    [cp, setCp] = useState(""),
    [filter, setFilter] = useState("");
  const route = routes.find((r) => r.id === routeId);
  const sid = person.trim().toUpperCase(),
    stu = students.find((s) => s.id === sid);
  const add = () => {
    if (!me) return;
    const id = kind === "Student" ? stu?.id : person;
    if (!id)
      return void toast.error(
        kind === "Student" ? "Enter a valid Student ID" : "Choose an employee",
      );
    if (ok(ops.assign({ routeId, kind, personId: id, checkpoint: cp }, me.id), "Added to route")) {
      setPerson("");
      setCp("");
    }
  };
  const label = (m: { kind: string; personId: string }) =>
    m.kind === "Student"
      ? (() => {
          const s = students.find((x) => x.id === m.personId);
          return s ? fullName(s) : m.personId;
        })()
      : (emps.find((e) => e.id === m.personId)?.name ?? m.personId);
  const rows = useMemo(
    () => members.filter((m) => !filter || m.routeId === filter),
    [members, filter],
  );
  return (
    <OpsPage
      title="Assign Route"
      subtitle="Put a student (by Student ID) or an employee on a route. One route per person; a full route cannot take more."
    >
      <Card>
        <div className="grid gap-3 sm:grid-cols-5">
          <Sel
            label="Who"
            value={kind}
            onChange={(v) => {
              setKind((v || "Student") as "Student" | "Employee");
              setPerson("");
            }}
            options={["Student", "Employee"]}
            placeholder=""
          />
          {kind === "Student" ? (
            <label className={lbl}>
              Student ID *
              <input
                value={person}
                onChange={(e) => setPerson(e.target.value.slice(0, 20))}
                placeholder="RIS-2026-001"
                className={`${inputCls} font-mono uppercase`}
              />
              {person && (
                <span className={stu ? "text-success" : "text-destructive"}>
                  {stu ? `${fullName(stu)} · ${stu.className}` : "No student with this ID"}
                </span>
              )}
            </label>
          ) : (
            <Sel
              label="Select employee *"
              value={person}
              onChange={setPerson}
              options={empOptions(emps)}
            />
          )}
          <Sel
            label="Route *"
            value={routeId}
            onChange={(v) => {
              setRoute(v);
              setCp("");
            }}
            options={routes.map((r) => ({ value: r.id, label: r.name }))}
          />
          <Sel label="Checkpoint" value={cp} onChange={setCp} options={route?.checkpoints ?? []} />
          <div className="flex items-end">
            <button type="button" onClick={add} className={btn}>
              Add
            </button>
          </div>
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard icon={Bus} label="Routes" value={String(routes.length)} />
        <StatCard
          icon={Boxes}
          label="People on routes"
          value={String(members.length)}
          tone="brand"
        />
      </div>
      <Card
        action={
          <FilterSelect
            value={filter}
            onChange={setFilter}
            options={routes.map((r) => r.id)}
            placeholder="All routes"
          />
        }
      >
        <DataTable
          rowKey={(m) => m.personId}
          rows={rows}
          empty="Nobody assigned yet"
          cols={[
            {
              label: "Person",
              cell: (m) => (
                <span>
                  <b className="text-primary">{label(m)}</b>
                  <span className="block text-xs">
                    {m.kind === "Student" ? <StudentIdLink id={m.personId} /> : m.personId}
                  </span>
                </span>
              ),
              primary: true,
            },
            { label: "Type", cell: (m) => m.kind },
            {
              label: "Route",
              cell: (m) => routes.find((r) => r.id === m.routeId)?.name ?? m.routeId,
            },
            { label: "Checkpoint", cell: (m) => m.checkpoint || "—" },
            { label: "Since", cell: (m) => fmtDate(m.since) },
            {
              label: "Action",
              cell: (m) => (
                <GhostBtn
                  tone="danger"
                  onClick={() => {
                    if (me) {
                      ops.unassign(m.personId, me.id);
                      toast.success("Removed");
                    }
                  }}
                >
                  Remove
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
    </OpsPage>
  );
}
