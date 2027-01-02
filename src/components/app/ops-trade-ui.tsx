// Store pages for sales and purchases, their invoices and their payments. The school server keeps the
// bills, moves the stock and posts each payment to Finance as a pending entry.
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Plus, ShoppingCart, Trash2, Truck, Wallet } from "lucide-react";
import { Brand } from "./Brand";
import { Card, Pill, StatCard } from "./ui";
import { DataTable, FilterSelect, GhostBtn, PrintBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { Sel, Sure, Txt, btn, lbl } from "./finance-ui";
import { ServerState, report } from "./settings-ui";
import { OpsPage, Search, addBtn, has, rmBtn } from "./ops-shared";
import { fmtDate, taka } from "@/lib/portal-data";
import { ACCOUNTS, type Account } from "@/lib/finance-store";
import { refreshOps, trade, useOpsData } from "@/lib/ops-client";
import {
  dealDue,
  dealPaid,
  dealTotal,
  lineTotal,
  type Deal,
  type Line,
  type OpsData,
} from "@/lib/ops-rules";
import { today } from "@/lib/dates";

// ===================== Store: sale / purchase =====================
const blankLine = (): Line => ({ productId: "", description: "", qty: 1, price: 0, discount: 0 });
export function DealPage({ kind }: { kind: Deal["kind"] }) {
  const { data, failed } = useOpsData();
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState(""),
    [partyId, setParty] = useState(""),
    [date, setDate] = useState(today());
  const [lines, setLines] = useState<Line[]>([blankLine()]),
    [extra, setExtra] = useState(""),
    [discType, setDT] = useState<"৳" | "%">("৳");
  const [paid, setPaid] = useState(""),
    [account, setAccount] = useState<Account>("Cash"),
    [sure, setSure] = useState(false),
    [done, setDone] = useState<string | null>(null);
  const products = data?.products ?? [],
    parties = (kind === "Sale" ? data?.customers : data?.vendors) ?? [];
  const matches = find.trim() ? parties.filter((p) => has(find, p.name, p.mobile)).slice(0, 5) : [];
  const party = parties.find((p) => p.id === partyId);
  const upd = (i: number, p: Partial<Line>) =>
    setLines((x) => x.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const draft = { lines, extraDiscount: Math.max(0, Number(extra) || 0), discType };
  const total = dealTotal(draft);
  const save = async () => {
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    setBusy(true);
    const r = await trade.saveDeal({
      kind,
      partyId,
      day: date,
      ...draft,
      paid: Math.max(0, Number(paid) || 0),
      account,
    });
    setBusy(false);
    if ("error" in r) return void toast.error(r.error);
    toast.success(kind === "Sale" ? "Sale saved — stock reduced" : "Purchase saved — stock added");
    setDone(r.id);
    setLines([blankLine()]);
    setExtra("");
    setPaid("");
    setSure(false);
  };
  return (
    <OpsPage
      title={kind === "Sale" ? "Product Sale" : "Product Purchase"}
      subtitle={
        kind === "Sale"
          ? "Sell from stock. Stock cannot go below zero; money received goes to Finance for approval."
          : "Buy stock from a vendor. Stock and buying price update; payment goes to Finance for approval."
      }
    >
      {!data && <ServerState failed={failed} onRetry={() => void refreshOps()} />}
      {done && (
        <Card>
          <p className="text-sm">
            Saved as <b className="font-mono">{done}</b>.{" "}
            {kind === "Sale"
              ? "Open Invoice to print it."
              : "See it in Purchase History / Billing."}
          </p>
        </Card>
      )}
      <Card title={kind === "Sale" ? "Customer" : "Vendor"}>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={`${lbl} relative`}>
            Search mobile number / name
            <input
              value={find}
              onChange={(e) => setFind(e.target.value.slice(0, 40))}
              className={inputCls}
            />
            {matches.length > 0 && (
              <ul className="absolute top-full z-10 mt-1 w-full overflow-hidden rounded-xl border bg-card shadow-soft">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setParty(p.id);
                        setFind("");
                      }}
                      className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                    >
                      <b className="text-primary">{p.name}</b> · {p.mobile}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </label>
          <label className={lbl}>
            Selected
            <input
              readOnly
              value={party ? `${party.name} · ${party.mobile}` : ""}
              placeholder="None"
              className={`${inputCls} bg-muted`}
            />
          </label>
          <DateField label="Date" value={date} onChange={setDate} />
        </div>
      </Card>
      <Card title="Items" action={<b className="text-lg text-brand">{taka(total)}</b>}>
        <div className="space-y-3">
          {lines.map((l, i) => {
            const p = products.find((x) => x.id === l.productId);
            return (
              <div
                key={i}
                className="grid gap-2 rounded-2xl border p-3 sm:grid-cols-[2rem_2fr_2fr_1fr_1fr_1fr_1fr_2.75rem] sm:items-end"
              >
                <span className="text-sm font-bold text-muted-foreground">{i + 1}</span>
                <label className={lbl}>
                  Item
                  <select
                    value={l.productId}
                    aria-label="Item"
                    onChange={(e) => {
                      const np = products.find((x) => x.id === e.target.value);
                      upd(i, {
                        productId: e.target.value,
                        price: kind === "Sale" ? (np?.sell ?? 0) : (np?.buy ?? 0),
                      });
                    }}
                    className={inputCls}
                  >
                    <option value="">Choose an item</option>
                    {products.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                        {kind === "Sale" ? ` (${x.qty} in stock)` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <Txt
                  label="Description"
                  value={l.description}
                  onChange={(v) => upd(i, { description: v })}
                />
                <Txt
                  label="Qty"
                  type="number"
                  value={String(l.qty || "")}
                  onChange={(v) => upd(i, { qty: Math.max(0, Math.floor(Number(v) || 0)) })}
                  max={5}
                />
                <Txt
                  label="Price"
                  type="number"
                  value={String(l.price || "")}
                  onChange={(v) => upd(i, { price: Math.max(0, Number(v) || 0) })}
                  max={8}
                />
                <Txt
                  label="Discount ৳"
                  type="number"
                  value={String(l.discount || "")}
                  onChange={(v) => upd(i, { discount: Math.max(0, Number(v) || 0) })}
                  max={8}
                />
                <label className={lbl}>
                  Total
                  <input
                    readOnly
                    value={taka(lineTotal(l))}
                    className={`${inputCls} bg-muted ${kind === "Sale" && p && l.qty > p.qty ? "text-destructive" : ""}`}
                  />
                </label>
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
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setLines((x) => (x.length >= 40 ? x : [...x, blankLine()]))}
          className={`${addBtn} mt-3`}
        >
          <Plus className="size-4" />
          Add
        </button>
        <div className="mt-5 grid gap-3 sm:grid-cols-5">
          <Txt label="Overall discount" type="number" value={extra} onChange={setExtra} max={8} />
          <Sel
            label="Discount type"
            value={discType}
            onChange={(v) => setDT(v as "৳" | "%")}
            options={["৳", "%"]}
            placeholder=""
          />
          <Txt
            label={kind === "Sale" ? "Received now (৳)" : "Paid now (৳)"}
            type="number"
            value={paid}
            onChange={setPaid}
            max={9}
          />
          <Sel
            label="Payment mode"
            value={account}
            onChange={(v) => setAccount(v as Account)}
            options={ACCOUNTS}
            placeholder=""
          />
          <label className={lbl}>
            Due after this
            <input
              readOnly
              value={taka(Math.max(0, total - (Number(paid) || 0)))}
              className={`${inputCls} bg-muted`}
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Sure v={sure} set={setSure} />
          <button type="button" onClick={save} disabled={busy || !data} className={btn}>
            Proceed to Payment
          </button>
        </div>
      </Card>
    </OpsPage>
  );
}

function DealDoc({ d, data, onClose }: { d: Deal; data: OpsData; onClose: () => void }) {
  const { products } = data,
    party = (d.kind === "Sale" ? data.customers : data.vendors).find((p) => p.id === d.partyId);
  return (
    <Card
      action={
        <span className="flex gap-2 print:hidden">
          <PrintBtn />
          <GhostBtn onClick={onClose}>Close</GhostBtn>
        </span>
      }
    >
      <div className="mx-auto max-w-2xl space-y-4 text-sm">
        <div className="flex items-start justify-between border-b pb-3">
          <Brand />
          <div className="text-right">
            <p className="text-lg font-bold text-primary">
              {d.kind === "Sale" ? "INVOICE" : "PURCHASE BILL"}
            </p>
            <p className="font-mono text-xs">{d.id}</p>
            <p className="text-xs text-muted-foreground">{fmtDate(d.date)}</p>
          </div>
        </div>
        <p>
          <span className="text-muted-foreground">{d.kind === "Sale" ? "Bill to" : "Vendor"}:</span>{" "}
          <b>{party?.name ?? d.partyId}</b> · {party?.mobile}{" "}
          {party?.address && `· ${party.address}`}
        </p>
        <table className="w-full">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-1">#</th>
              <th>Item</th>
              <th className="text-right">Qty</th>
              <th className="text-right">Price</th>
              <th className="text-right">Disc.</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l, i) => (
              <tr key={i} className="border-b">
                <td className="py-1.5">{i + 1}</td>
                <td>
                  {products.find((p) => p.id === l.productId)?.name ?? l.productId}
                  {l.description && (
                    <span className="block text-xs text-muted-foreground">{l.description}</span>
                  )}
                </td>
                <td className="text-right">{l.qty}</td>
                <td className="text-right">{taka(l.price)}</td>
                <td className="text-right">{l.discount ? taka(l.discount) : "—"}</td>
                <td className="text-right">{taka(lineTotal(l))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ml-auto w-60 space-y-1">
          {d.extraDiscount > 0 && (
            <p className="flex justify-between">
              <span>Discount</span>
              <span>{d.discType === "%" ? `${d.extraDiscount}%` : taka(d.extraDiscount)}</span>
            </p>
          )}
          <p className="flex justify-between font-bold text-primary">
            <span>Total</span>
            <span>{taka(dealTotal(d))}</span>
          </p>
          <p className="flex justify-between">
            <span>Paid</span>
            <span>{taka(dealPaid(d))}</span>
          </p>
          <p className="flex justify-between font-bold">
            <span>Due</span>
            <span>{taka(dealDue(d))}</span>
          </p>
        </div>
      </div>
    </Card>
  );
}
/** Sale list / Invoice / Purchase history / Billing share one table. */
export function DealListPage({
  kind,
  mode,
}: {
  kind: Deal["kind"];
  mode: "list" | "doc" | "bill";
}) {
  const { data, failed } = useOpsData();
  const [q, setQ] = useState(""),
    [open, setOpen] = useState(""),
    [pay, setPay] = useState<Record<string, string>>({}),
    [due, setDue] = useState(""),
    [busy, setBusy] = useState("");
  const deals = (data?.deals ?? []).filter((d) => d.kind === kind);
  const parties = (kind === "Sale" ? data?.customers : data?.vendors) ?? [];
  const nm = (id: string) => parties.find((p) => p.id === id)?.name ?? id;
  const rows = deals.filter(
    (d) =>
      has(q, d.id, nm(d.partyId)) && (!due || (due === "Due" ? dealDue(d) > 0 : dealDue(d) === 0)),
  );
  const shown = deals.find((d) => d.id === open);
  const takePayment = async (d: Deal) => {
    setBusy(d.id);
    // The money goes into the account the bill was opened with.
    const problem = await trade.payDeal(d.id, Number(pay[d.id] ?? dealDue(d)), d.account);
    setBusy("");
    if (report(problem, kind === "Sale" ? "Payment received" : "Payment recorded"))
      setPay(({ [d.id]: _done, ...rest }) => rest);
  };
  const title =
    kind === "Sale"
      ? mode === "doc"
        ? "Invoice"
        : "Product Sale List"
      : mode === "bill"
        ? "Billing"
        : "Purchase History";
  return (
    <OpsPage
      title={title}
      subtitle={
        mode === "bill"
          ? "Vendor bills with what is still owed. Payments go to Finance for approval."
          : mode === "doc"
            ? "Open any sale to view or print its invoice and collect the remaining due."
            : "Every saved " + kind.toLowerCase() + " with total, paid and due."
      }
    >
      {!data ? (
        <ServerState failed={failed} onRetry={() => void refreshOps()} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              icon={kind === "Sale" ? ShoppingCart : Truck}
              label={kind === "Sale" ? "Sales" : "Purchases"}
              value={String(deals.length)}
            />
            <StatCard
              icon={Wallet}
              label="Total"
              value={taka(deals.reduce((a, d) => a + dealTotal(d), 0))}
              tone="brand"
            />
            <StatCard
              icon={AlertTriangle}
              label="Due"
              value={taka(deals.reduce((a, d) => a + dealDue(d), 0))}
              tone="danger"
            />
          </div>
          {shown && <DealDoc d={shown} data={data} onClose={() => setOpen("")} />}
          <Card
            action={
              <span className="flex gap-2">
                <FilterSelect
                  value={due}
                  onChange={setDue}
                  options={["Due", "Paid"]}
                  placeholder="All"
                />
                <Search q={q} setQ={setQ} />
              </span>
            }
          >
            <DataTable
              rowKey={(d) => d.id}
              rows={rows}
              empty={`No ${kind.toLowerCase()} yet`}
              cols={[
                { label: "ID", cell: (d) => <span className="font-mono text-xs">{d.id}</span> },
                {
                  label: kind === "Sale" ? "Customer" : "Vendor",
                  cell: (d) => <b className="text-primary">{nm(d.partyId)}</b>,
                  primary: true,
                },
                { label: "Items", cell: (d) => d.lines.reduce((a, l) => a + l.qty, 0) },
                {
                  label: "Discount",
                  cell: (d) =>
                    d.extraDiscount
                      ? d.discType === "%"
                        ? `${d.extraDiscount}%`
                        : taka(d.extraDiscount)
                      : "—",
                },
                { label: "Total", cell: (d) => <b>{taka(dealTotal(d))}</b> },
                {
                  label: "Due",
                  cell: (d) => (
                    <Pill tone={dealDue(d) ? "danger" : "success"}>
                      {dealDue(d) ? taka(dealDue(d)) : "Paid"}
                    </Pill>
                  ),
                },
                { label: "Date", cell: (d) => fmtDate(d.date) },
                {
                  label: "Action",
                  cell: (d) => (
                    <span className="flex gap-1">
                      <GhostBtn onClick={() => setOpen(d.id)}>
                        {kind === "Sale" ? "Invoice" : "View"}
                      </GhostBtn>
                      {mode !== "list" && dealDue(d) > 0 && (
                        <>
                          <input
                            aria-label="Amount"
                            type="number"
                            min={0}
                            value={pay[d.id] ?? String(dealDue(d))}
                            onChange={(e) =>
                              setPay((x) => ({ ...x, [d.id]: e.target.value.slice(0, 9) }))
                            }
                            className={`${inputCls} w-24`}
                          />
                          <GhostBtn
                            tone="success"
                            disabled={busy === d.id}
                            onClick={() => void takePayment(d)}
                          >
                            {kind === "Sale" ? "Receive" : "Pay"}
                          </GhostBtn>
                        </>
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </Card>
        </>
      )}
    </OpsPage>
  );
}
