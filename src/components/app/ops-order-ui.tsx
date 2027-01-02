// Steps 2 and 3 of procurement: the comparative statement and the purchase or work orders made
// from it. A CS may choose different suppliers per item; each gets their own order.
import { useState } from "react";
import { toast } from "sonner";
import { Brand } from "./Brand";
import { Card, Pill } from "./ui";
import { DataTable, GhostBtn, PrintBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { Sel, Txt, btn, lbl, tone } from "./finance-ui";
import { OpsPage, useEmpName } from "./ops-shared";
import { ServerDate, decided, useMayDecide, useProcurementPage } from "./ops-procurement-shared";
import { fmtDate, taka } from "@/lib/portal-data";
import { procurement } from "@/lib/ops-procurement-client";
import {
  bestQuote,
  poLinesFromCs,
  poTotal,
  unorderedSuppliers,
  type CsItem,
  type Quote,
} from "@/lib/ops-rules";
import { today } from "@/lib/dates";

const emptyQuotes = (): Quote[] =>
  [0, 1, 2].map(() => ({ supplierId: "", brand: "", price: 0, delivery: "" }));
export function CsGeneratePage() {
  const { data, suppliers: sups, pending } = useProcurementPage(),
    reqs = data.requisitions.filter((r) => r.status === "Approved");
  const [reqId, setReq] = useState(""),
    [busy, setBusy] = useState(false),
    [items, setItems] = useState<CsItem[]>([]);
  const pick = (id: string) => {
    setReq(id);
    const r = reqs.find((x) => x.id === id);
    setItems(r ? r.lines.map((l) => ({ ...l, quotes: emptyQuotes(), chosen: "" })) : []);
  };
  const updQ = (i: number, k: number, p: Partial<Quote>) =>
    setItems((x) =>
      x.map((it, j) => {
        if (j !== i) return it;
        const quotes = it.quotes.map((q, n) => (n === k ? { ...q, ...p } : q));
        const n2 = { ...it, quotes };
        return {
          ...n2,
          chosen:
            it.chosen && quotes.some((q) => q.supplierId === it.chosen)
              ? it.chosen
              : (bestQuote(n2)?.supplierId ?? ""),
        };
      }),
    );
  const submit = async () => {
    if (!reqId) return void toast.error("Choose an approved requisition");
    setBusy(true);
    const saved = await decided(
      procurement.addCs({
        reqId,
        items: items.map(({ chosen, ...it }) => ({ ...it, chosenSupplierId: chosen })),
      }),
      "CS submitted for approval",
    );
    setBusy(false);
    if (saved) {
      setReq("");
      setItems([]);
    }
  };
  return (
    <OpsPage
      title="CS Generation"
      subtitle="Step 2: comparative statement — three supplier quotes per item. The lowest price is pre-selected."
    >
      {pending}
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <Sel
            label="MR ID (approved requisition) *"
            value={reqId}
            onChange={pick}
            options={reqs.map((r) => ({ value: r.id, label: `${r.id} · ${r.location}` }))}
          />
          <ServerDate label="Generate date" />
        </div>
        {!reqs.length && (
          <p className="mt-3 text-sm text-muted-foreground">
            No approved requisition is waiting for a CS.
          </p>
        )}
      </Card>
      {items.map((it, i) => (
        <Card key={i} title={`${i + 1}. ${it.item} — ${it.qty} ${it.unit}`}>
          <div className="grid gap-3 lg:grid-cols-3">
            {it.quotes.map((q, k) => (
              <div
                key={k}
                className={`space-y-2 rounded-2xl border p-3 ${it.chosen && it.chosen === q.supplierId ? "border-brand bg-brand/5" : ""}`}
              >
                <p className="text-xs font-bold tracking-wide text-brand uppercase">
                  Supplier {k + 1}
                </p>
                <Sel
                  label="Supplier name"
                  value={q.supplierId}
                  onChange={(v) => updQ(i, k, { supplierId: v })}
                  options={sups.map((s) => ({ value: s.id, label: s.name }))}
                />
                <Txt
                  label="Brand / origin"
                  value={q.brand}
                  onChange={(v) => updQ(i, k, { brand: v })}
                  max={60}
                />
                <Txt
                  label="Quoted unit price (৳)"
                  type="number"
                  value={String(q.price || "")}
                  onChange={(v) => updQ(i, k, { price: Math.max(0, Number(v) || 0) })}
                  max={9}
                />
                <Txt
                  label="Delivery time"
                  value={q.delivery}
                  onChange={(v) => updQ(i, k, { delivery: v })}
                  max={30}
                  placeholder="e.g. 3 days"
                />
                {q.supplierId && (
                  <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                    <input
                      type="radio"
                      name={`chosen-${i}`}
                      checked={it.chosen === q.supplierId}
                      onChange={() =>
                        setItems((x) =>
                          x.map((y, j) => (j === i ? { ...y, chosen: q.supplierId } : y)),
                        )
                      }
                      className="size-5 accent-[var(--color-brand)]"
                    />
                    Choose · {taka(q.price * it.qty)}
                  </label>
                )}
              </div>
            ))}
          </div>
          {it.chosen && bestQuote(it) && it.chosen !== bestQuote(it)!.supplierId && (
            <p className="mt-2 text-xs text-destructive">
              Not the lowest quote — the approver will see this.
            </p>
          )}
        </Card>
      ))}
      {items.length > 0 && (
        <button type="button" disabled={busy} onClick={() => void submit()} className={btn}>
          Submit
        </button>
      )}
    </OpsPage>
  );
}
export function CsListPage() {
  const { data, supplierName: sn, pending } = useProcurementPage(),
    mayDecide = useMayDecide(),
    list = data.cs,
    nm = useEmpName();
  const [open, setOpen] = useState<string | null>(null);
  const cur = list.find((c) => c.id === open);
  return (
    <OpsPage
      title="CS List"
      subtitle="Approve a CS to allow a purchase/work order with the chosen suppliers."
    >
      {pending}
      {cur && (
        <Card
          title={`${cur.id} · ${cur.reqId}`}
          action={
            <span className="flex gap-2">
              <PrintBtn />
              <GhostBtn onClick={() => setOpen(null)}>Close</GhostBtn>
            </span>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Item</th>
                  {[1, 2, 3].map((n) => (
                    <th key={n}>Supplier {n}</th>
                  ))}
                  <th>Chosen</th>
                </tr>
              </thead>
              <tbody>
                {cur.items.map((it) => {
                  const best = bestQuote(it);
                  return (
                    <tr key={it.item} className="border-b align-top">
                      <td className="py-2">
                        <b className="text-primary">{it.item}</b>
                        <span className="block text-xs text-muted-foreground">
                          {it.qty} {it.unit}
                        </span>
                      </td>
                      {it.quotes.map((q, k) => (
                        <td
                          key={k}
                          className={`py-2 ${best?.supplierId === q.supplierId ? "text-success" : ""}`}
                        >
                          {sn(q.supplierId)}
                          <span className="block text-xs">
                            {taka(q.price)} · {q.brand || "—"} · {q.delivery || "—"}
                          </span>
                        </td>
                      ))}
                      <td className="py-2 font-semibold">
                        {sn(it.chosen)}
                        {best && it.chosen !== best.supplierId && (
                          <span className="block text-xs text-destructive">not lowest</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <Card>
        <DataTable
          rowKey={(c) => c.id}
          rows={list}
          empty="No CS yet"
          cols={[
            {
              label: "CS ID",
              cell: (c) => <span className="font-mono text-xs">{c.id}</span>,
              primary: true,
            },
            { label: "Requisition ID", cell: (c) => c.reqId },
            { label: "Total items", cell: (c) => c.items.length },
            {
              label: "Status",
              cell: (c) => (
                <span>
                  <Pill tone={tone(c.status)}>{c.status}</Pill>
                  {c.checkedBy && (
                    <span className="block text-xs text-muted-foreground">{nm(c.checkedBy)}</span>
                  )}
                </span>
              ),
            },
            { label: "Create date", cell: (c) => fmtDate(c.date) },
            {
              label: "Action",
              cell: (c) => (
                <span className="flex gap-1">
                  <GhostBtn onClick={() => setOpen(c.id)}>View</GhostBtn>
                  {c.status === "Pending" && mayDecide(c.byId) && (
                    <>
                      <GhostBtn
                        tone="success"
                        onClick={() =>
                          void decided(procurement.decideCs(c.id, "Approved"), "CS approved")
                        }
                      >
                        Approve
                      </GhostBtn>
                      <GhostBtn
                        tone="danger"
                        onClick={() =>
                          void decided(procurement.decideCs(c.id, "Rejected"), "CS rejected")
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

export function GenerateOrderPage() {
  const { data, suppliers: sups, supplierName, pending } = useProcurementPage();
  const ordered = (id: string) => data.pos.filter((p) => p.csId === id).map((p) => p.supplierId);
  // An approved CS stays here until every supplier chosen in it has an order.
  const cs = data.cs.filter(
    (c) => c.status === "Approved" && unorderedSuppliers(c.items, ordered(c.id)).length > 0,
  );
  const [type, setType] = useState(""),
    [csId, setCs] = useState(""),
    [sup, setSup] = useState(""),
    [start, setStart] = useState(today()),
    [end, setEnd] = useState(today()),
    [busy, setBusy] = useState(false);
  const [loc, setLoc] = useState(""),
    [vat, setVat] = useState("0"),
    [tax, setTax] = useState("0"),
    [terms, setTerms] = useState("");
  const c = cs.find((x) => x.id === csId);
  const supsInCs = c ? unorderedSuppliers(c.items, ordered(c.id)) : [];
  const s = sups.find((x) => x.id === sup);
  const lines = c && supsInCs.includes(sup) ? poLinesFromCs(c.items, sup) : [];
  const draft = { lines, vatPct: Number(vat) || 0, taxPct: Number(tax) || 0 };
  const submit = async () => {
    if (!c) return void toast.error("Choose an approved CS");
    if (!type || !sup) return void toast.error("Choose PO type and supplier");
    setBusy(true);
    const saved = await decided(
      procurement.issueOrder({
        type: type as "Purchase Order" | "Work Order",
        csId,
        supplierId: sup,
        location: loc.trim(),
        startDate: start,
        endDate: end,
        vatPct: draft.vatPct,
        taxPct: draft.taxPct,
        terms: terms.trim(),
      }),
      "Order issued",
    );
    setBusy(false);
    if (saved) {
      setSup("");
      setTerms("");
    }
  };
  return (
    <OpsPage
      title="Generate Order"
      subtitle="Step 3: purchase or work order to a supplier chosen in an approved CS. Prices come from the CS."
    >
      {pending}
      <Card>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Sel
            label="PO type *"
            value={type}
            onChange={setType}
            options={["Purchase Order", "Work Order"]}
          />
          <ServerDate label="PO date" />
          <Sel
            label="CS ID *"
            value={csId}
            onChange={(v) => {
              setCs(v);
              setSup("");
            }}
            options={cs.map((x) => ({ value: x.id, label: `${x.id} · ${x.reqId}` }))}
          />
          <label className={lbl}>
            MR ID
            <input readOnly value={c?.reqId ?? ""} className={`${inputCls} bg-muted`} />
          </label>
          <Sel
            label="Supplier *"
            value={sup}
            onChange={setSup}
            options={supsInCs.map((id) => ({ value: id, label: supplierName(id) }))}
          />
          <Txt label="Location" value={loc} onChange={setLoc} />
          <label className={lbl}>
            Contact / POC
            <input
              readOnly
              value={s ? `${s.phone} · ${s.poc || "—"}` : ""}
              className={`${inputCls} bg-muted`}
            />
          </label>
          <DateField label="Expected start" value={start} onChange={setStart} />
          <DateField label="Expected end" value={end} onChange={setEnd} />
        </div>
      </Card>
      {lines.length > 0 && (
        <Card
          title="Order lines"
          action={<b className="text-lg text-brand">{taka(poTotal(draft))}</b>}
        >
          <DataTable
            rowKey={(l) => l.item}
            rows={lines}
            cols={[
              {
                label: "Item",
                cell: (l) => <b className="text-primary">{l.item}</b>,
                primary: true,
              },
              { label: "Description", cell: (l) => l.description || "—" },
              { label: "Brand", cell: (l) => l.brand || "—" },
              { label: "Quantity", cell: (l) => l.qty },
              { label: "Amount", cell: (l) => taka(l.amount) },
            ]}
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Txt label="VAT %" type="number" value={vat} onChange={setVat} max={4} />
            <Txt label="Tax %" type="number" value={tax} onChange={setTax} max={4} />
            <Txt label="Terms & conditions" value={terms} onChange={setTerms} max={300} />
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
export function OrderListPage() {
  const { data, supplierName: sn, pending } = useProcurementPage(),
    list = data.pos;
  const [open, setOpen] = useState<string | null>(null);
  const cur = list.find((p) => p.id === open);
  return (
    <OpsPage
      title="Order List"
      subtitle="Purchase and work orders. Mark received when goods arrive — suppliers can only be paid after that."
    >
      {pending}
      {cur && (
        <Card
          action={
            <span className="flex gap-2 print:hidden">
              <PrintBtn />
              <GhostBtn onClick={() => setOpen(null)}>Close</GhostBtn>
            </span>
          }
        >
          <div className="mx-auto max-w-2xl space-y-3 text-sm">
            <div className="flex items-start justify-between border-b pb-3">
              <Brand />
              <div className="text-right">
                <p className="text-lg font-bold text-primary">{cur.type.toUpperCase()}</p>
                <p className="font-mono text-xs">{cur.id}</p>
                <p className="text-xs">{fmtDate(cur.date)}</p>
              </div>
            </div>
            <p>
              To: <b>{sn(cur.supplierId)}</b> · {cur.contact} · POC {cur.poc || "—"}
            </p>
            <p className="text-muted-foreground">
              Ref CS {cur.csId} · MR {cur.reqId} · Delivery {cur.location || "—"} ·{" "}
              {fmtDate(cur.start)} – {fmtDate(cur.end)}
            </p>
            <DataTable
              rowKey={(l) => l.item}
              rows={cur.lines}
              cols={[
                { label: "Item", cell: (l) => l.item, primary: true },
                { label: "Brand", cell: (l) => l.brand || "—" },
                { label: "Qty", cell: (l) => l.qty },
                { label: "Amount", cell: (l) => taka(l.amount) },
              ]}
            />
            <p className="text-right">
              VAT {cur.vatPct}% · Tax {cur.taxPct}% ·{" "}
              <b className="text-lg text-primary">Total {taka(poTotal(cur))}</b>
            </p>
            {cur.terms && <p className="rounded-xl bg-muted p-3 text-xs">{cur.terms}</p>}
          </div>
        </Card>
      )}
      <Card>
        <DataTable
          rowKey={(p) => p.id}
          rows={list}
          empty="No order yet"
          cols={[
            { label: "PO ID", cell: (p) => <span className="font-mono text-xs">{p.id}</span> },
            { label: "Order type", cell: (p) => p.type },
            {
              label: "Supplier",
              cell: (p) => <b className="text-primary">{sn(p.supplierId)}</b>,
              primary: true,
            },
            { label: "Start / end", cell: (p) => `${fmtDate(p.start)} – ${fmtDate(p.end)}` },
            { label: "Total", cell: (p) => <b>{taka(poTotal(p))}</b> },
            {
              label: "Status",
              cell: (p) => <Pill tone={p.status === "Open" ? "brand" : "success"}>{p.status}</Pill>,
            },
            {
              label: "Action",
              cell: (p) => (
                <span className="flex gap-1">
                  <GhostBtn onClick={() => setOpen(p.id)}>View</GhostBtn>
                  {p.status === "Open" && (
                    <GhostBtn
                      tone="success"
                      onClick={() => void decided(procurement.receive(p.id), "Marked received")}
                    >
                      Received
                    </GhostBtn>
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
