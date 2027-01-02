// Step 1 of procurement: raising a requisition, deciding it and following its chain. The records
// are on the school server (ops-procurement-client.ts); the server checks every step again.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Card, Pill } from "./ui";
import { DataTable, FilterSelect, GhostBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { Sel, Sure, Txt, btn, lbl, tone, useCampusChoice, useCampuses } from "./finance-ui";
import { OpsPage, Search, addBtn, has, rmBtn, useEmpName } from "./ops-shared";
import { decided, useMayDecide, useProcurementPage } from "./ops-procurement-shared";
import { useEmployee } from "@/lib/session";
import { fmtDate } from "@/lib/portal-data";
import { procurement } from "@/lib/ops-procurement-client";
import { UNITS, type ProcurementData, type ReqLine } from "@/lib/ops-rules";
import { today } from "@/lib/dates";

const blankReq = (): ReqLine => ({ item: "", description: "", qty: 1, unit: "Piece" });
export function MakeRequisitionPage() {
  const me = useEmployee(),
    campuses = useCampuses();
  const [type, setType] = useState(""),
    { campus, setCampus } = useCampusChoice(),
    [loc, setLoc] = useState(""),
    [prio, setPrio] = useState(""),
    [exp, setExp] = useState(today());
  const [lines, setLines] = useState<ReqLine[]>([blankReq()]),
    [sure, setSure] = useState(false);
  const upd = (i: number, p: Partial<ReqLine>) =>
    setLines((x) => x.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const [busy, setBusy] = useState(false);
  const submit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!me) return;
    if (!type || !prio) return void toast.error("Choose requisition type and priority");
    const form = ev.currentTarget;
    const file = (form.elements.namedItem("doc") as HTMLInputElement).files?.[0];
    if (
      file &&
      (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) ||
        file.size > 5 * 1024 * 1024)
    )
      return void toast.error("Document must be PDF/JPG/PNG under 5 MB");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    setBusy(true);
    const saved = await decided(
      procurement.raise({
        type: type as "Academic" | "Admin",
        designation: me.designation,
        campus,
        location: loc.trim(),
        priority: prio as "Urgent" | "Regular",
        expected: exp,
        lines: lines.map((l) => ({ ...l, item: l.item.trim() })),
        ...(file ? { docName: file.name.slice(0, 120) } : {}),
      }),
      "Requisition submitted for approval",
    );
    setBusy(false);
    if (saved) {
      form.reset();
      setLines([blankReq()]);
      setLoc("");
      setSure(false);
    }
  };
  return (
    <OpsPage
      title="Make Requisition"
      subtitle="Step 1 of procurement: ask for items. After approval, a CS compares three suppliers."
    >
      <form onSubmit={(ev) => void submit(ev)} className="space-y-5">
        <Card title="Requisition">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Sel
              label="Requisition type *"
              value={type}
              onChange={setType}
              options={["Academic", "Admin"]}
            />
            <label className={lbl}>
              Requester
              <input
                readOnly
                value={me ? `${me.name} · ${me.designation}` : ""}
                className={`${inputCls} bg-muted`}
              />
            </label>
            <Sel
              label="Campus"
              value={campus}
              onChange={setCampus}
              options={campuses}
              placeholder=""
            />
            <Txt
              label="Specific location *"
              value={loc}
              onChange={setLoc}
              placeholder="e.g. Grade 3 room"
            />
            <Sel
              label="Priority *"
              value={prio}
              onChange={setPrio}
              options={["Urgent", "Regular"]}
            />
            <DateField label="Expected date" value={exp} onChange={setExp} />
            <label className={lbl}>
              Add documents
              <input
                name="doc"
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                className={`${inputCls} py-2`}
              />
            </label>
          </div>
        </Card>
        <Card title="Items">
          <div className="space-y-3">
            {lines.map((l, i) => (
              <div
                key={i}
                className="grid gap-2 rounded-2xl border p-3 sm:grid-cols-[2rem_2fr_2fr_1fr_1fr_2.75rem] sm:items-end"
              >
                <span className="text-sm font-bold text-muted-foreground">{i + 1}</span>
                <Txt label="Item" value={l.item} onChange={(v) => upd(i, { item: v })} max={80} />
                <Txt
                  label="Item description"
                  value={l.description}
                  onChange={(v) => upd(i, { description: v })}
                />
                <Txt
                  label="Quantity"
                  type="number"
                  value={String(l.qty || "")}
                  onChange={(v) => upd(i, { qty: Math.max(0, Number(v) || 0) })}
                  max={6}
                />
                <Sel
                  label="Unit"
                  value={l.unit}
                  onChange={(v) => upd(i, { unit: v || "Piece" })}
                  options={UNITS}
                  placeholder=""
                />
                <button
                  type="button"
                  aria-label="Remove item"
                  disabled={lines.length === 1}
                  onClick={() => setLines((x) => x.filter((_, j) => j !== i))}
                  className={rmBtn}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setLines((x) => (x.length >= 30 ? x : [...x, blankReq()]))}
            className={`${addBtn} mt-3`}
          >
            <Plus className="size-4" />
            Add more
          </button>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Sure v={sure} set={setSure} />
            <button type="submit" disabled={busy} className={btn}>
              Save & Submit
            </button>
          </div>
        </Card>
      </form>
    </OpsPage>
  );
}
export function RequisitionListPage() {
  const { data, pending } = useProcurementPage(),
    mayDecide = useMayDecide(),
    list = data.requisitions,
    nm = useEmpName();
  const [q, setQ] = useState(""),
    [st, setSt] = useState(""),
    [open, setOpen] = useState<string | null>(null);
  const cur = list.find((r) => r.id === open);
  return (
    <OpsPage
      title="Requisition List"
      subtitle="Approve or reject requisitions. The person who raised it cannot approve it."
    >
      {pending}
      {cur && (
        <Card
          title={`${cur.id} · ${cur.location}`}
          action={<GhostBtn onClick={() => setOpen(null)}>Close</GhostBtn>}
        >
          <DataTable
            rowKey={(l) => l.item + l.description}
            rows={cur.lines}
            cols={[
              {
                label: "Item",
                cell: (l) => <b className="text-primary">{l.item}</b>,
                primary: true,
              },
              { label: "Description", cell: (l) => l.description || "—" },
              { label: "Quantity", cell: (l) => `${l.qty} ${l.unit}` },
            ]}
          />
          {cur.docName && (
            <p className="mt-2 text-xs text-muted-foreground">Document: {cur.docName}</p>
          )}
          <ReqStepper reqId={cur.id} status={cur.status} data={data} />
        </Card>
      )}
      <Card
        action={
          <span className="flex gap-2">
            <FilterSelect
              value={st}
              onChange={setSt}
              options={["Pending", "Approved", "Rejected", "CS Done", "Ordered"]}
              placeholder="All status"
            />
            <Search q={q} setQ={setQ} />
          </span>
        }
      >
        <DataTable
          rowKey={(r) => r.id}
          rows={list.filter(
            (r) => (!st || r.status === st) && has(q, r.id, r.requester, r.location),
          )}
          cols={[
            {
              label: "Requisition ID",
              cell: (r) => <span className="font-mono text-xs">{r.id}</span>,
            },
            { label: "Type", cell: (r) => r.type },
            {
              label: "Requester",
              cell: (r) => (
                <span>
                  <b className="text-primary">{r.requester}</b>
                  <span className="block text-xs text-muted-foreground">{r.designation}</span>
                </span>
              ),
              primary: true,
            },
            { label: "Campus", cell: (r) => `${r.campus} · ${r.location}` },
            {
              label: "Priority",
              cell: (r) => (
                <Pill tone={r.priority === "Urgent" ? "danger" : "neutral"}>{r.priority}</Pill>
              ),
            },
            {
              label: "Status",
              cell: (r) => (
                <span>
                  <Pill tone={tone(r.status)}>{r.status}</Pill>
                  {r.checkedBy && (
                    <span className="block text-xs text-muted-foreground">{nm(r.checkedBy)}</span>
                  )}
                </span>
              ),
            },
            {
              label: "Create / expected",
              cell: (r) => (
                <span className="text-xs">
                  {fmtDate(r.createdOn)}
                  <span className="block text-muted-foreground">{fmtDate(r.expected)}</span>
                </span>
              ),
            },
            {
              label: "Action",
              cell: (r) => (
                <span className="flex gap-1">
                  <GhostBtn onClick={() => setOpen(r.id)}>View</GhostBtn>
                  {r.status === "Pending" && mayDecide(r.byId) && (
                    <>
                      <GhostBtn
                        tone="success"
                        onClick={() =>
                          void decided(procurement.decideRequisition(r.id, "Approved"), "Approved")
                        }
                      >
                        Approve
                      </GhostBtn>
                      <GhostBtn
                        tone="danger"
                        onClick={() =>
                          void decided(procurement.decideRequisition(r.id, "Rejected"), "Rejected")
                        }
                      >
                        Reject
                      </GhostBtn>
                    </>
                  )}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </OpsPage>
  );
}
/** Requisition → CS → PO → FR → SP progress with a direct link to the next step. */
function ReqStepper({
  reqId,
  status,
  data: s,
}: {
  reqId: string;
  status: string;
  data: ProcurementData;
}) {
  const cs = s.cs.find((c) => c.reqId === reqId && c.status !== "Rejected");
  const fr = s.frs.find((f) => f.kind === "FR" && f.reqId === reqId && f.status !== "Rejected");
  const sp = s.frs.find((f) => f.kind === "SP" && f.reqId === reqId && f.status !== "Rejected");
  const steps = [
    { label: "Requisition", done: status !== "Pending" && status !== "Rejected" },
    {
      label: "Comparative statement",
      done: cs?.status === "Approved",
      to: "/staff/ops/cs-generate" as const,
    },
    {
      label: "Purchase order",
      done: status === "Ordered" || status === "Closed",
      to: "/staff/ops/order" as const,
    },
    { label: "Fund requisition", done: fr?.status === "Approved", to: "/staff/ops/fr" as const },
    { label: "Supplier payment", done: sp?.status === "Approved", to: "/staff/ops/sp" as const },
  ];
  const next = status === "Rejected" ? -1 : steps.findIndex((x) => !x.done);
  const nx = next > 0 ? steps[next] : undefined;
  return (
    <div className="mt-4 rounded-2xl border bg-secondary/30 p-3">
      <ol className="flex flex-wrap items-center gap-2 text-xs">
        {steps.map((x, i) => (
          <li key={x.label} className="flex items-center gap-2">
            <span
              className={`grid size-6 place-items-center rounded-full font-bold ${x.done ? "bg-success text-background" : i === next ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground"}`}
            >
              {x.done ? "✓" : i + 1}
            </span>
            <span
              className={
                x.done || i === next ? "font-semibold text-primary" : "text-muted-foreground"
              }
            >
              {x.label}
            </span>
            {i < steps.length - 1 && <span className="text-muted-foreground">›</span>}
          </li>
        ))}
      </ol>
      {status === "Rejected" ? (
        <p className="mt-2 text-xs text-destructive">Rejected — the chain stops here.</p>
      ) : next === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Waiting for approval of the requisition.
        </p>
      ) : nx?.to ? (
        <Link
          to={nx.to}
          className="mt-3 inline-flex h-10 items-center rounded-xl bg-brand px-4 text-xs font-semibold text-brand-foreground"
        >
          Go to next step: {nx.label} →
        </Link>
      ) : next === -1 ? (
        <p className="mt-2 text-xs font-semibold text-success">All steps complete.</p>
      ) : null}
    </div>
  );
}
