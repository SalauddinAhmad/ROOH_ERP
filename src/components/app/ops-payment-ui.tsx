// Steps 4 and 5 of procurement: fund requisitions and supplier payments. A payment goes only to the
// order's supplier, and the server posts it to Finance when it is approved.
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Card, Pill } from "./ui";
import { DataTable, GhostBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { Sel, Txt, btn, lbl, tone, useCampuses } from "./finance-ui";
import { OpsPage, rmBtn, useEmpName } from "./ops-shared";
import { ServerDate, decided, useMayDecide, useProcurementPage } from "./ops-procurement-shared";
import { fmtDate, taka } from "@/lib/portal-data";
import { procurement } from "@/lib/ops-procurement-client";
import { frTotal, poTotal, spentOnFr, type FR, type FrLine } from "@/lib/ops-rules";
import { today } from "@/lib/dates";

const blankFr = (): FrLine => ({
  item: "",
  campus: "",
  supplierId: "",
  mop: "CHEQUE",
  amount: 0,
  remark: "",
});
export function MakeFrPage({ kind }: { kind: FR["kind"] }) {
  const { data: s, suppliers: sups, supplierName, pending } = useProcurementPage(),
    campuses = useCampuses();
  const [poId, setPo] = useState(""),
    [frId, setFr] = useState(""),
    [exp, setExp] = useState(today()),
    [busy, setBusy] = useState(false),
    [lines, setLines] = useState<FrLine[]>([]);
  const po =
    kind === "FR"
      ? s.pos.find((p) => p.id === poId)
      : s.pos.find((p) => p.id === s.frs.find((f) => f.id === frId)?.poId);
  const approvedFr = s.frs.filter(
    (f) => f.kind === "FR" && f.status === "Approved" && spentOnFr(f.id, s.frs) < frTotal(f),
  );
  const start = (id: string) => {
    if (kind === "FR") {
      setPo(id);
      const p = s.pos.find((x) => x.id === id);
      setLines(
        p
          ? p.lines.map((l) => ({
              ...blankFr(),
              item: l.item,
              campus: campuses[0] ?? "",
              supplierId: p.supplierId,
              amount: Math.round(l.amount * (1 + (p.vatPct + p.taxPct) / 100)),
            }))
          : [],
      );
    } else {
      setFr(id);
      const f = s.frs.find((x) => x.id === id);
      setLines(f ? f.lines.map((l) => ({ ...l })) : []);
    }
  };
  const upd = (i: number, p: Partial<FrLine>) =>
    setLines((x) => x.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const submit = async () => {
    setBusy(true);
    const sent = lines.map(({ item, campus, mop, amount, remark, supplierId }) => ({
      item,
      campus,
      mop,
      amount,
      remark,
      supplierId,
    }));
    const saved = await decided(
      kind === "FR"
        ? procurement.raiseFr({
            poId,
            expected: exp,
            lines: sent.map(({ supplierId: _payee, ...l }) => l),
          })
        : procurement.raiseSp({ frId, expected: exp, lines: sent }),
      `${kind} submitted for approval`,
    );
    setBusy(false);
    if (saved) {
      setPo("");
      setFr("");
      setLines([]);
    }
  };
  return (
    <OpsPage
      title={kind === "FR" ? "Make FR" : "Make SP"}
      subtitle={
        kind === "FR"
          ? "Step 4: fund requisition — ask Accounts for money against an order. Cannot exceed the order total."
          : "Step 5: supplier payment against an approved FR, after goods are received. On approval it goes to Finance as an expense."
      }
    >
      {pending}
      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          {kind === "FR" ? (
            <Sel
              label="Order (PO) *"
              value={poId}
              onChange={start}
              options={s.pos.map((p) => ({
                value: p.id,
                label: `${p.id} · ${supplierName(p.supplierId)} · ${taka(poTotal(p))}`,
              }))}
            />
          ) : (
            <Sel
              label="Approved FR *"
              value={frId}
              onChange={start}
              options={approvedFr.map((f) => ({
                value: f.id,
                label: `${f.id} · ${taka(frTotal(f) - spentOnFr(f.id, s.frs))} left`,
              }))}
            />
          )}
          <label className={lbl}>
            Requisition ID
            <input readOnly value={po?.reqId ?? ""} className={`${inputCls} bg-muted`} />
          </label>
          <ServerDate label="Generate date" />
          <DateField label="Expected date" value={exp} onChange={setExp} />
        </div>
      </Card>
      {lines.length > 0 && (
        <Card
          title="Lines"
          action={<b className="text-lg text-brand">{taka(frTotal({ lines }))}</b>}
        >
          <div className="space-y-3">
            {lines.map((l, i) => (
              <div
                key={i}
                className="grid gap-2 rounded-2xl border p-3 sm:grid-cols-[2rem_1.5fr_1.5fr_1.5fr_1fr_1fr_1.5fr_2.75rem] sm:items-end"
              >
                <span className="text-sm font-bold text-muted-foreground">{i + 1}</span>
                <label className={lbl}>
                  Item
                  <input readOnly value={l.item} className={`${inputCls} bg-muted`} />
                </label>
                <Sel
                  label="Campus"
                  value={l.campus}
                  onChange={(v) => upd(i, { campus: v })}
                  options={campuses}
                  placeholder=""
                />
                <label className={lbl}>
                  Vendor
                  <input
                    readOnly
                    value={sups.find((x) => x.id === l.supplierId)?.name ?? ""}
                    className={`${inputCls} bg-muted`}
                  />
                </label>
                <Sel
                  label="MOP"
                  value={l.mop}
                  onChange={(v) => upd(i, { mop: (v || "CHEQUE") as FrLine["mop"] })}
                  options={["CHEQUE", "CASH"]}
                  placeholder=""
                />
                <Txt
                  label="Amount"
                  type="number"
                  value={String(l.amount || "")}
                  onChange={(v) => upd(i, { amount: Math.max(0, Number(v) || 0) })}
                  max={9}
                />
                <Txt label="Remark" value={l.remark} onChange={(v) => upd(i, { remark: v })} />
                <button
                  type="button"
                  aria-label="Remove line"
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
            disabled={busy}
            onClick={() => void submit()}
            className={`${btn} mt-4`}
          >
            Save & Submit
          </button>
        </Card>
      )}
    </OpsPage>
  );
}
export function FrListPage({ kind }: { kind: FR["kind"] }) {
  const { data: s, pending } = useProcurementPage(),
    mayDecide = useMayDecide(),
    nm = useEmpName();
  const list = s.frs.filter((f) => f.kind === kind);
  return (
    <OpsPage
      title={kind === "FR" ? "FR List" : "SP List"}
      subtitle={
        kind === "FR"
          ? "Fund requisitions with how much has been paid against each."
          : "Supplier payments. Approval sends the amount to Finance → Approve Expense."
      }
    >
      {pending}
      <Card>
        <DataTable
          rowKey={(f) => f.id}
          rows={list}
          empty={`No ${kind} yet`}
          cols={[
            {
              label: `${kind} ID`,
              cell: (f) => <span className="font-mono text-xs">{f.id}</span>,
              primary: true,
            },
            {
              label: kind === "FR" ? "Order" : "Against FR",
              cell: (f) => (kind === "FR" ? f.poId : f.frId),
            },
            {
              label: "Generate / expected",
              cell: (f) => (
                <span className="text-xs">
                  {fmtDate(f.date)}
                  <span className="block text-muted-foreground">{fmtDate(f.expected)}</span>
                </span>
              ),
            },
            { label: "Items", cell: (f) => f.lines.map((l) => l.item).join(", ") },
            { label: "Amount", cell: (f) => <b>{taka(frTotal(f))}</b> },
            ...(kind === "FR"
              ? [{ label: "Paid (SP)", cell: (f: FR) => taka(spentOnFr(f.id, s.frs)) }]
              : []),
            {
              label: "Status",
              cell: (f) => (
                <span>
                  <Pill tone={tone(f.status)}>{f.status}</Pill>
                  {f.checkedBy && (
                    <span className="block text-xs text-muted-foreground">{nm(f.checkedBy)}</span>
                  )}
                </span>
              ),
            },
            {
              label: "Action",
              cell: (f) =>
                f.status === "Pending" && mayDecide(f.byId, kind === "SP" ? "payment" : "paper") ? (
                  <span className="flex gap-1">
                    <GhostBtn
                      tone="success"
                      onClick={() =>
                        void decided(procurement.decideFr(f.id, "Approved"), "Approved")
                      }
                    >
                      Approve
                    </GhostBtn>
                    <GhostBtn
                      tone="danger"
                      onClick={() =>
                        void decided(procurement.decideFr(f.id, "Rejected"), "Rejected")
                      }
                    >
                      Reject
                    </GhostBtn>
                  </span>
                ) : f.status === "Pending" ? (
                  <span className="text-xs text-muted-foreground">Needs another approver</span>
                ) : (
                  "—"
                ),
            },
          ]}
        />
      </Card>
    </OpsPage>
  );
}
