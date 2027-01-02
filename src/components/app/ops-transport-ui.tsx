// Transport routes and who rides them. The records are on the school server (transport-client.ts),
// which keeps a full route full and one route per person.
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Boxes, Bus, Plus } from "lucide-react";
import { Card, Pill, StatCard } from "./ui";
import { DataTable, FilterSelect, GhostBtn, inputCls } from "./forms";
import { StudentIdLink } from "./StudentId";
import { Sel, Txt, btn, lbl } from "./finance-ui";
import { OpsPage, RowActions, addBtn, useEmpName } from "./ops-shared";
import { ServerState, report } from "./settings-ui";
import { useStaffNames } from "@/lib/staff-names-client";
import { fullName, useStudents } from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";
import { refreshTransport, transport, useTransport } from "@/lib/transport-client";

/** Routes and riders from the school server; `pending` stands in until they have loaded. */
function useTransportPage() {
  const { data, failed } = useTransport();
  return {
    routes: data?.routes ?? [],
    riders: data?.riders ?? [],
    pending: data ? null : <ServerState failed={failed} onRetry={() => void refreshTransport()} />,
  };
}

export function MakeRoutePage() {
  const people = useStaffNames(),
    { routes, riders, pending } = useTransportPage(),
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
    [busy, setBusy] = useState(false),
    [cp, setCp] = useState("");
  const up = (k: keyof typeof blank) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const { id, ...fields } = f;
    setBusy(true);
    const saved = report(await transport.saveRoute(fields, id), "Route saved");
    setBusy(false);
    if (saved) setF(blank);
  };
  const remove = async (id: string) => {
    if (report(await transport.removeRoute(id), "Route deleted") && f.id === id) setF(blank);
  };
  return (
    <OpsPage
      title="Make Route"
      subtitle="School transport routes with times, supervisor, seats and checkpoints."
    >
      {pending}
      {people.failed && <ServerState failed onRetry={people.load} />}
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
              options={people.options}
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
            <button type="button" disabled={busy} onClick={() => void save()} className={btn}>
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
                const n = riders.filter((m) => m.routeId === r.id).length;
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
                  onDelete={() => void remove(r.id)}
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
  const people = useStaffNames(),
    students = useStudents((s) => s.students),
    { routes, riders, pending } = useTransportPage();
  const [kind, setKind] = useState<"Student" | "Employee">("Student"),
    [person, setPerson] = useState(""),
    [routeId, setRoute] = useState(""),
    [cp, setCp] = useState(""),
    [busy, setBusy] = useState(false),
    [filter, setFilter] = useState("");
  const route = routes.find((r) => r.id === routeId);
  const sid = person.trim().toUpperCase(),
    stu = students.find((s) => s.id === sid);
  const add = async () => {
    const id = kind === "Student" ? sid : person;
    if (!id)
      return void toast.error(
        kind === "Student" ? "Enter a valid Student ID" : "Choose an employee",
      );
    setBusy(true);
    const saved = report(
      await transport.assign({ routeId, kind, personId: id, checkpoint: cp }),
      "Added to route",
    );
    setBusy(false);
    if (saved) {
      setPerson("");
      setCp("");
    }
  };
  const rows = useMemo(
    () => riders.filter((m) => !filter || m.routeId === filter),
    [riders, filter],
  );
  return (
    <OpsPage
      title="Assign Route"
      subtitle="Put a student (by Student ID) or an employee on a route. One route per person; a full route cannot take more."
    >
      {pending}
      {people.failed && <ServerState failed onRetry={people.load} />}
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
              options={people.options}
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
            <button type="button" disabled={busy} onClick={() => void add()} className={btn}>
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
          value={String(riders.length)}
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
          rowKey={(m) => m.id}
          rows={rows}
          empty="Nobody assigned yet"
          cols={[
            {
              label: "Person",
              cell: (m) => (
                <span>
                  <b className="text-primary">{m.name || m.personId}</b>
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
                  onClick={() =>
                    void transport.unassign(m.id).then((err) => report(err, "Removed"))
                  }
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
