// Store & Operations pages: store/inventory, procurement chain and transport. Same blocks as every section.
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  AlertTriangle,
  Boxes,
  Bus,
  Pencil,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import { ModulePage } from "./ModulePage";
import { Brand } from "./Brand";
import { Card, Pill, StatCard } from "./ui";
import { DataTable, FilterSelect, GhostBtn, PrintBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { EmpCell, empOptions } from "./hr-ui";
import { StudentIdLink } from "./StudentId";
import { Sel, Sure, Txt, btn, lbl, ok, tone, useCampusChoice, useCampuses } from "./finance-ui";
import { useEmployee } from "@/lib/session";
import { deletionCheck, useHR } from "@/lib/hr-store";
import { fullName, useStudents } from "@/lib/student-store";
import { fmtDate, taka } from "@/lib/portal-data";
import { ACCOUNTS, isFinalApprover, type Account } from "@/lib/finance-store";
import {
  UNITS,
  bestQuote,
  dealDue,
  dealPaid,
  dealTotal,
  frTotal,
  lineTotal,
  ops,
  poTotal,
  spentOnFr,
  useOps,
  type CsItem,
  type Deal,
  type FR,
  type FrLine,
  type Line,
  type Party,
  type PoLine,
  type Quote,
  type ReqLine,
} from "@/lib/ops-store";
import { today } from "@/lib/dates";

export function OpsPage(props: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ModulePage
      perm="module.operations"
      section="operations"
      sectionLabel="Store & Operations"
      {...props}
    />
  );
}
const rmBtn =
  "grid size-11 shrink-0 place-items-center rounded-xl text-destructive hover:bg-destructive/10 disabled:opacity-30";
const addBtn =
  "inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold text-primary hover:bg-muted";
function useEmpName() {
  const e = useHR((s) => s.employees);
  return (id: string) => e.find((x) => x.id === id)?.name ?? (id || "—");
}
function RowActions({
  name,
  onEdit,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const me = useEmployee();
  const removable = !!me && !deletionCheck(me.id);
  return (
    <span className="flex justify-end gap-1">
      <button
        type="button"
        onClick={onEdit}
        className="rounded-full p-2 hover:bg-muted"
        aria-label={`Edit ${name}`}
      >
        <Pencil className="size-4" />
      </button>
      {removable && (
        <button
          type="button"
          onClick={() => {
            if (confirm(`Delete ${name}?`)) onDelete();
          }}
          className="rounded-full p-2 text-destructive hover:bg-destructive/10"
          aria-label={`Delete ${name}`}
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </span>
  );
}
function Search({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  return (
    <input
      value={q}
      onChange={(e) => setQ(e.target.value.slice(0, 40))}
      placeholder="Search…"
      aria-label="Search"
      className={`${inputCls} w-48`}
    />
  );
}
const has = (q: string, ...f: (string | number)[]) =>
  f.join(" ").toLowerCase().includes(q.trim().toLowerCase());

// ===================== Store: customers & vendors =====================
const emptyParty: Omit<Party, "id"> = {
  name: "",
  address: "",
  deliveryAddress: "",
  mobile: "",
  whatsapp: "",
  district: "",
  email: "",
  policeStation: "",
  notes: "",
};
export function PartyPage({ kind }: { kind: "customers" | "vendors" }) {
  const me = useEmployee();
  const list = useOps((s) => s[kind]);
  const [f, setF] = useState(emptyParty),
    [q, setQ] = useState(""),
    [editId, setEdit] = useState("");
  const up = (k: keyof typeof emptyParty) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const vendor = kind === "vendors",
    noun = vendor ? "Vendor" : "Customer";
  const add = () => {
    if (
      ok(
        ops.addParty(kind, { ...f, name: f.name.trim() }, editId || undefined),
        editId ? `${noun} updated` : `${noun} added`,
      )
    ) {
      setF(emptyParty);
      setEdit("");
    }
  };
  return (
    <OpsPage
      title={vendor ? "Vendor" : "Customer"}
      subtitle={
        vendor
          ? "People and shops the store buys from."
          : "People who buy from the school store. Search by mobile number at sale time."
      }
    >
      <Card title={editId ? `Edit ${noun.toLowerCase()} ${editId}` : `Add ${noun.toLowerCase()}`}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Txt
              label={`${vendor ? "Vendor" : "Customer"} name *`}
              value={f.name}
              onChange={up("name")}
            />
            <Txt
              label={`Address${vendor ? " *" : ""}`}
              value={f.address}
              onChange={up("address")}
              max={200}
            />
            {!vendor && (
              <Txt
                label="Delivery address"
                value={f.deliveryAddress}
                onChange={up("deliveryAddress")}
                max={200}
              />
            )}
            <Txt
              label="Mobile number *"
              value={f.mobile}
              onChange={(v) => up("mobile")(v.replace(/\D/g, ""))}
              max={11}
              placeholder="01XXXXXXXXX"
            />
            <Txt
              label="WhatsApp number"
              value={f.whatsapp}
              onChange={(v) => up("whatsapp")(v.replace(/\D/g, ""))}
              max={11}
            />
            <Txt label="District" value={f.district} onChange={up("district")} max={40} />
            <Txt
              label={`Email${vendor ? " *" : ""}`}
              type="email"
              value={f.email}
              onChange={up("email")}
              max={120}
            />
            <Txt
              label="Police station"
              value={f.policeStation}
              onChange={up("policeStation")}
              max={40}
            />
          </div>
          <label className={lbl}>
            Notes
            <textarea
              value={f.notes}
              onChange={(e) => up("notes")(e.target.value.slice(0, 300))}
              rows={2}
              className={`${inputCls} h-auto py-2`}
            />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={add} className={btn}>
              {editId ? "Save changes" : "Add"}
            </button>
            {editId && (
              <GhostBtn
                onClick={() => {
                  setEdit("");
                  setF(emptyParty);
                }}
              >
                Cancel
              </GhostBtn>
            )}
          </div>
        </div>
      </Card>
      <Card
        title={`${vendor ? "Vendors" : "Customers"} (${list.length})`}
        action={<Search q={q} setQ={setQ} />}
      >
        <DataTable
          rowKey={(p) => p.id}
          rows={list.filter((p) => has(q, p.name, p.mobile, p.district))}
          cols={[
            {
              label: "Name",
              cell: (p) => (
                <span>
                  <b className="text-primary">{p.name}</b>
                  <span className="block font-mono text-xs text-muted-foreground">{p.id}</span>
                </span>
              ),
              primary: true,
            },
            { label: "Mobile", cell: (p) => p.mobile },
            { label: "Address", cell: (p) => p.address || "—" },
            { label: "District", cell: (p) => p.district || "—" },
            { label: "Email", cell: (p) => p.email || "—" },
            {
              label: "",
              cell: (p) => (
                <RowActions
                  name={p.name}
                  onEdit={() => {
                    const { id, ...rest } = p;
                    setF({ ...emptyParty, ...rest });
                    setEdit(id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onDelete={() => {
                    if (
                      ok(ops.removeParty(kind, p.id, me?.id ?? ""), `${noun} deleted`) &&
                      editId === p.id
                    ) {
                      setEdit("");
                      setF(emptyParty);
                    }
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

// ===================== Store: products =====================
export function ProductInfoPage() {
  const me = useEmployee();
  const list = useOps((s) => s.products);
  const [name, setName] = useState(""),
    [desc, setDesc] = useState(""),
    [sell, setSell] = useState(""),
    [reorder, setReorder] = useState("10"),
    [q, setQ] = useState(""),
    [editId, setEdit] = useState("");
  const reset = () => {
    setName("");
    setDesc("");
    setSell("");
    setReorder("10");
    setEdit("");
  };
  const add = () => {
    const d = {
      name: name.trim(),
      description: desc.trim().slice(0, 120),
      sell: Math.max(0, Number(sell) || 0),
      reorder: Math.max(0, Number(reorder) || 0),
    };
    if (
      ok(
        editId ? ops.editProduct(editId, d) : ops.addProduct({ ...d, buy: 0 }),
        editId ? "Product updated" : "Product added",
      )
    )
      reset();
  };
  return (
    <OpsPage
      title="Product Info"
      subtitle="The item list for the store. Stock starts at 0 and only changes through purchases and sales."
    >
      <Card title={editId ? `Edit product ${editId}` : "Add product"}>
        <div className="grid gap-3 sm:grid-cols-5">
          <Txt label="Product name *" value={name} onChange={setName} max={80} />
          <Txt label="Description" value={desc} onChange={setDesc} />
          <Txt label="Selling price (৳)" type="number" value={sell} onChange={setSell} max={8} />
          <Txt label="Re-order level" type="number" value={reorder} onChange={setReorder} max={5} />
          <div className="flex items-end gap-2">
            <button type="button" onClick={add} className={btn}>
              {editId ? "Save changes" : "Add"}
            </button>
            {editId && <GhostBtn onClick={reset}>Cancel</GhostBtn>}
          </div>
        </div>
      </Card>
      <Card title={`Products (${list.length})`} action={<Search q={q} setQ={setQ} />}>
        <DataTable
          rowKey={(p) => p.id}
          rows={list.filter((p) => has(q, p.id, p.name, p.description))}
          cols={[
            { label: "Product ID", cell: (p) => <span className="font-mono text-xs">{p.id}</span> },
            {
              label: "Product name",
              cell: (p) => <b className="text-primary">{p.name}</b>,
              primary: true,
            },
            { label: "Description", cell: (p) => p.description || "—" },
            { label: "Selling price", cell: (p) => taka(p.sell) },
            { label: "Re-order", cell: (p) => p.reorder },
            {
              label: "Stock",
              cell: (p) => <Pill tone={p.qty <= p.reorder ? "danger" : "success"}>{p.qty}</Pill>,
            },
            {
              label: "",
              cell: (p) => (
                <RowActions
                  name={p.name}
                  onEdit={() => {
                    setEdit(p.id);
                    setName(p.name);
                    setDesc(p.description);
                    setSell(String(p.sell));
                    setReorder(String(p.reorder));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onDelete={() => {
                    if (
                      ok(ops.removeProduct(p.id, me?.id ?? ""), "Product deleted") &&
                      editId === p.id
                    )
                      reset();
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
export function StoreProductsPage() {
  const list = useOps((s) => s.products);
  const [low, setLow] = useState(false);
  const rows = list.filter((p) => !low || p.qty <= p.reorder);
  return (
    <OpsPage
      title="Store Products"
      subtitle="Current stock with buying and selling price."
      action={<PrintBtn />}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Boxes} label="Items" value={String(list.length)} />
        <StatCard
          icon={Wallet}
          label="Stock value (buying)"
          value={taka(list.reduce((a, p) => a + p.qty * p.buy, 0))}
          tone="brand"
        />
        <StatCard
          icon={AlertTriangle}
          label="Low stock"
          value={String(list.filter((p) => p.qty <= p.reorder).length)}
          tone="danger"
        />
      </div>
      <Card
        action={
          <label className="flex items-center gap-2 text-sm print:hidden">
            <input
              type="checkbox"
              checked={low}
              onChange={(e) => setLow(e.target.checked)}
              className="size-5 accent-[var(--color-brand)]"
            />
            Low stock only
          </label>
        }
      >
        <DataTable
          rowKey={(p) => p.id}
          rows={rows}
          cols={[
            { label: "Product ID", cell: (p) => <span className="font-mono text-xs">{p.id}</span> },
            {
              label: "Item name",
              cell: (p) => <b className="text-primary">{p.name}</b>,
              primary: true,
            },
            { label: "Description", cell: (p) => p.description || "—" },
            {
              label: "Qty",
              cell: (p) => <Pill tone={p.qty <= p.reorder ? "danger" : "success"}>{p.qty}</Pill>,
            },
            { label: "Buying price", cell: (p) => taka(p.buy) },
            { label: "Selling price", cell: (p) => taka(p.sell) },
          ]}
        />
      </Card>
    </OpsPage>
  );
}

// ===================== Store: sale / purchase =====================
const blankLine = (): Line => ({ productId: "", description: "", qty: 1, price: 0, discount: 0 });
export function DealPage({ kind }: { kind: Deal["kind"] }) {
  const me = useEmployee(),
    products = useOps((s) => s.products),
    parties = useOps((s) => (kind === "Sale" ? s.customers : s.vendors));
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
  // One key per deal being entered: a retry after a lost reply cannot post the Finance entry twice.
  const [saveKey, setSaveKey] = useState(() => crypto.randomUUID());
  const matches = find.trim() ? parties.filter((p) => has(find, p.name, p.mobile)).slice(0, 5) : [];
  const party = parties.find((p) => p.id === partyId);
  const upd = (i: number, p: Partial<Line>) =>
    setLines((x) => x.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const draft = { lines, extraDiscount: Math.max(0, Number(extra) || 0), discType };
  const total = dealTotal(draft);
  const save = async () => {
    if (!me) return;
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    const r = await ops.saveDeal(
      {
        kind,
        partyId,
        date,
        ...draft,
        paid: Math.max(0, Number(paid) || 0),
        account,
        byId: me.id,
      },
      saveKey,
    );
    if (ok(r, kind === "Sale" ? "Sale saved — stock reduced" : "Purchase saved — stock added")) {
      setDone(r.ok ? (r.id ?? null) : null);
      setSaveKey(crypto.randomUUID());
      setLines([blankLine()]);
      setExtra("");
      setPaid("");
      setSure(false);
    }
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
          <button type="button" onClick={save} className={btn}>
            Proceed to Payment
          </button>
        </div>
      </Card>
    </OpsPage>
  );
}

function DealDoc({ d, onClose }: { d: Deal; onClose: () => void }) {
  const products = useOps((s) => s.products),
    party = useOps((s) => (d.kind === "Sale" ? s.customers : s.vendors)).find(
      (p) => p.id === d.partyId,
    );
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
  const me = useEmployee(),
    deals = useOps((s) => s.deals).filter((d) => d.kind === kind);
  const parties = useOps((s) => (kind === "Sale" ? s.customers : s.vendors));
  const [q, setQ] = useState(""),
    [open, setOpen] = useState<Deal | null>(null),
    [pay, setPay] = useState<Record<string, string>>({}),
    [due, setDue] = useState("");
  const nm = (id: string) => parties.find((p) => p.id === id)?.name ?? id;
  const rows = deals.filter(
    (d) =>
      has(q, d.id, nm(d.partyId)) && (!due || (due === "Due" ? dealDue(d) > 0 : dealDue(d) === 0)),
  );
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
      {open && (
        <DealDoc d={deals.find((d) => d.id === open.id) ?? open} onClose={() => setOpen(null)} />
      )}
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
                  <GhostBtn onClick={() => setOpen(d)}>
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
                        onClick={async () =>
                          me &&
                          ok(
                            await ops.payDeal(d.id, Number(pay[d.id] ?? dealDue(d)), me.id),
                            kind === "Sale" ? "Payment received" : "Payment recorded",
                          )
                        }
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
    </OpsPage>
  );
}

// ===================== Procurement =====================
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
  const submit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!me) return;
    if (!type || !prio) return void toast.error("Choose requisition type and priority");
    const file = (ev.currentTarget.elements.namedItem("doc") as HTMLInputElement).files?.[0];
    if (
      file &&
      (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) ||
        file.size > 5 * 1024 * 1024)
    )
      return void toast.error("Document must be PDF/JPG/PNG under 5 MB");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    if (
      ok(
        ops.addRequisition({
          type: type as "Academic" | "Admin",
          requester: me.name,
          designation: me.designation,
          campus,
          location: loc.trim(),
          priority: prio as "Urgent" | "Regular",
          expected: exp,
          lines: lines.map((l) => ({ ...l, item: l.item.trim() })),
          file: file
            ? { name: file.name.slice(0, 120), size: file.size, type: file.type }
            : undefined,
          byId: me.id,
        }),
        "Requisition submitted for approval",
      )
    ) {
      ev.currentTarget.reset();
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
      <form onSubmit={submit} className="space-y-5">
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
            <button type="submit" className={btn}>
              Save & Submit
            </button>
          </div>
        </Card>
      </form>
    </OpsPage>
  );
}
export function RequisitionListPage() {
  const me = useEmployee(),
    list = useOps((s) => s.requisitions),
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
          {cur.file && (
            <p className="mt-2 text-xs text-muted-foreground">Document: {cur.file.name}</p>
          )}
          <ReqStepper reqId={cur.id} status={cur.status} />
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
                  {r.status === "Pending" &&
                    isFinalApprover(me?.role) &&
                    r.byId !== me?.id &&
                    me && (
                      <>
                        <GhostBtn
                          tone="success"
                          onClick={() =>
                            ok(ops.decideRequisition(r.id, "Approved", me.id), "Approved")
                          }
                        >
                          Approve
                        </GhostBtn>
                        <GhostBtn
                          tone="danger"
                          onClick={() =>
                            ok(ops.decideRequisition(r.id, "Rejected", me.id), "Rejected")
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
function ReqStepper({ reqId, status }: { reqId: string; status: string }) {
  const s = useOps((x) => x);
  const cs = s.cs.find((c) => c.reqId === reqId && c.status !== "Rejected");
  const po = s.pos.find((p) => p.reqId === reqId);
  const fr = s.frs.find((f) => f.kind === "FR" && f.reqId === reqId && f.status !== "Rejected");
  const sp = s.frs.find((f) => f.kind === "SP" && f.reqId === reqId && f.status !== "Rejected");
  const steps = [
    { label: "Requisition", done: status !== "Pending" && status !== "Rejected" },
    {
      label: "Comparative statement",
      done: cs?.status === "Approved",
      to: "/staff/ops/cs-generate" as const,
    },
    { label: "Purchase order", done: !!po, to: "/staff/ops/order" as const },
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

export function SuppliersPage() {
  const me = useEmployee();
  const list = useOps((s) => s.suppliers);
  const blank = {
    category: "",
    name: "",
    phone: "",
    email: "",
    location: "",
    poc: "",
    pocPhone: "",
  };
  const [f, setF] = useState(blank),
    [q, setQ] = useState(""),
    [editId, setEdit] = useState("");
  const up =
    (k: keyof typeof blank, digits = false) =>
    (v: string) =>
      setF((x) => ({ ...x, [k]: digits ? v.replace(/\D/g, "") : v }));
  return (
    <OpsPage title="Suppliers" subtitle="Approved suppliers who can quote in a CS.">
      <Card title={editId ? `Edit supplier ${editId}` : "Add supplier"}>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Txt label="Supplier category" value={f.category} onChange={up("category")} max={40} />
            <Txt label="Supplier name *" value={f.name} onChange={up("name")} />
            <Txt
              label="Supplier phone *"
              value={f.phone}
              onChange={up("phone", true)}
              max={11}
              placeholder="01XXXXXXXXX"
            />
            <Txt label="Supplier email" type="email" value={f.email} onChange={up("email")} />
            <Txt label="Supplier location" value={f.location} onChange={up("location")} />
            <Txt label="Supplier's POC" value={f.poc} onChange={up("poc")} />
            <Txt label="POC phone" value={f.pocPhone} onChange={up("pocPhone", true)} max={11} />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (
                  ok(
                    ops.addSupplier({ ...f, name: f.name.trim() }, editId || undefined),
                    editId ? "Supplier updated" : "Supplier added",
                  )
                ) {
                  setF(blank);
                  setEdit("");
                }
              }}
              className={btn}
            >
              {editId ? "Save changes" : "Add"}
            </button>
            {editId && (
              <GhostBtn
                onClick={() => {
                  setEdit("");
                  setF(blank);
                }}
              >
                Cancel
              </GhostBtn>
            )}
          </div>
        </div>
      </Card>
      <Card title={`Suppliers (${list.length})`} action={<Search q={q} setQ={setQ} />}>
        <DataTable
          rowKey={(s) => s.id}
          rows={list.filter((s) => has(q, s.name, s.category, s.location))}
          cols={[
            {
              label: "Supplier",
              cell: (s) => (
                <span>
                  <b className="text-primary">{s.name}</b>
                  <span className="block text-xs text-muted-foreground">{s.category || "—"}</span>
                </span>
              ),
              primary: true,
            },
            { label: "Phone", cell: (s) => s.phone },
            { label: "Location", cell: (s) => s.location || "—" },
            { label: "POC", cell: (s) => (s.poc ? `${s.poc} · ${s.pocPhone}` : "—") },
            {
              label: "",
              cell: (s) => (
                <RowActions
                  name={s.name}
                  onEdit={() => {
                    const { id, ...rest } = s;
                    setF(rest);
                    setEdit(id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onDelete={() => {
                    if (
                      ok(ops.removeSupplier(s.id, me?.id ?? ""), "Supplier deleted") &&
                      editId === s.id
                    ) {
                      setEdit("");
                      setF(blank);
                    }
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

const emptyQuotes = (): Quote[] =>
  [0, 1, 2].map(() => ({ supplierId: "", brand: "", price: 0, delivery: "" }));
export function CsGeneratePage() {
  const me = useEmployee(),
    reqs = useOps((s) => s.requisitions).filter((r) => r.status === "Approved"),
    sups = useOps((s) => s.suppliers);
  const [reqId, setReq] = useState(""),
    [date, setDate] = useState(today()),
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
  const submit = () => {
    if (!me) return;
    if (!reqId) return void toast.error("Choose an approved requisition");
    if (ok(ops.addCS({ reqId, date, items, byId: me.id }), "CS submitted for approval")) {
      setReq("");
      setItems([]);
    }
  };
  return (
    <OpsPage
      title="CS Generation"
      subtitle="Step 2: comparative statement — three supplier quotes per item. The lowest price is pre-selected."
    >
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <Sel
            label="MR ID (approved requisition) *"
            value={reqId}
            onChange={pick}
            options={reqs.map((r) => ({ value: r.id, label: `${r.id} · ${r.location}` }))}
          />
          <DateField label="Generate date" value={date} onChange={setDate} />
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
        <button type="button" onClick={submit} className={btn}>
          Submit
        </button>
      )}
    </OpsPage>
  );
}
export function CsListPage() {
  const me = useEmployee(),
    list = useOps((s) => s.cs),
    sups = useOps((s) => s.suppliers),
    nm = useEmpName();
  const [open, setOpen] = useState<string | null>(null);
  const sn = (id: string) => sups.find((s) => s.id === id)?.name ?? id;
  const cur = list.find((c) => c.id === open);
  return (
    <OpsPage
      title="CS List"
      subtitle="Approve a CS to allow a purchase/work order with the chosen suppliers."
    >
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
                  {c.status === "Pending" &&
                    isFinalApprover(me?.role) &&
                    c.byId !== me?.id &&
                    me && (
                      <>
                        <GhostBtn
                          tone="success"
                          onClick={() => ok(ops.decideCS(c.id, "Approved", me.id), "CS approved")}
                        >
                          Approve
                        </GhostBtn>
                        <GhostBtn
                          tone="danger"
                          onClick={() => ok(ops.decideCS(c.id, "Rejected", me.id), "CS rejected")}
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
  const me = useEmployee(),
    cs = useOps((s) => s.cs).filter((c) => c.status === "Approved"),
    sups = useOps((s) => s.suppliers),
    pos = useOps((s) => s.pos);
  const [type, setType] = useState(""),
    [date, setDate] = useState(today()),
    [csId, setCs] = useState(""),
    [sup, setSup] = useState(""),
    [start, setStart] = useState(today()),
    [end, setEnd] = useState(today());
  const [loc, setLoc] = useState(""),
    [vat, setVat] = useState("0"),
    [tax, setTax] = useState("0"),
    [terms, setTerms] = useState(""),
    [lines, setLines] = useState<PoLine[]>([]);
  const c = cs.find((x) => x.id === csId);
  const supsInCs = c
    ? [...new Set(c.items.map((i) => i.chosen))].filter(
        (id) => !pos.some((p) => p.csId === csId && p.supplierId === id),
      )
    : [];
  const s = sups.find((x) => x.id === sup);
  const pickSup = (id: string) => {
    setSup(id);
    setLines(
      c
        ? c.items
            .filter((it) => it.chosen === id)
            .map((it) => {
              const q = it.quotes.find((x) => x.supplierId === id)!;
              return {
                item: it.item,
                description: it.description,
                brand: q.brand,
                qty: it.qty,
                amount: q.price * it.qty,
              };
            })
        : [],
    );
  };
  const draft = { lines, vatPct: Number(vat) || 0, taxPct: Number(tax) || 0 };
  const submit = () => {
    if (!me || !c) return void toast.error("Choose an approved CS");
    if (!type || !sup) return void toast.error("Choose PO type and supplier");
    if (
      ok(
        ops.addPO({
          type: type as "Purchase Order" | "Work Order",
          date,
          csId,
          reqId: c.reqId,
          supplierId: sup,
          location: loc.trim(),
          contact: s?.phone ?? "",
          poc: s?.poc ?? "",
          start,
          end,
          ...draft,
          terms: terms.trim(),
          byId: me.id,
        }),
        "Order issued",
      )
    ) {
      setSup("");
      setLines([]);
      setTerms("");
    }
  };
  return (
    <OpsPage
      title="Generate Order"
      subtitle="Step 3: purchase or work order to a supplier chosen in an approved CS. Prices come from the CS."
    >
      <Card>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Sel
            label="PO type *"
            value={type}
            onChange={setType}
            options={["Purchase Order", "Work Order"]}
          />
          <DateField label="PO date" value={date} onChange={setDate} />
          <Sel
            label="CS ID *"
            value={csId}
            onChange={(v) => {
              setCs(v);
              setSup("");
              setLines([]);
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
            onChange={pickSup}
            options={supsInCs.map((id) => ({
              value: id,
              label: sups.find((x) => x.id === id)?.name ?? id,
            }))}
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
          <button type="button" onClick={submit} className={`${btn} mt-4`}>
            Save & Submit
          </button>
        </Card>
      )}
    </OpsPage>
  );
}
export function OrderListPage() {
  const me = useEmployee(),
    list = useOps((s) => s.pos),
    sups = useOps((s) => s.suppliers);
  const [open, setOpen] = useState<string | null>(null);
  const cur = list.find((p) => p.id === open),
    sn = (id: string) => sups.find((s) => s.id === id)?.name ?? id;
  return (
    <OpsPage
      title="Order List"
      subtitle="Purchase and work orders. Mark received when goods arrive — suppliers can only be paid after that."
    >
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
                  {p.status === "Open" && me && (
                    <GhostBtn
                      tone="success"
                      onClick={() => {
                        ops.receivePO(p.id, me.id);
                        toast.success("Marked received");
                      }}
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

const blankFr = (): FrLine => ({
  item: "",
  campus: "",
  supplierId: "",
  mop: "CHEQUE",
  amount: 0,
  remark: "",
});
export function MakeFrPage({ kind }: { kind: FR["kind"] }) {
  const me = useEmployee(),
    campuses = useCampuses(),
    s = useOps((x) => x),
    sups = s.suppliers;
  const [poId, setPo] = useState(""),
    [frId, setFr] = useState(""),
    [date, setDate] = useState(today()),
    [exp, setExp] = useState(today()),
    [lines, setLines] = useState<FrLine[]>([]);
  const po =
    kind === "FR"
      ? s.pos.find((p) => p.id === poId)
      : s.pos.find((p) => p.id === s.frs.find((f) => f.id === frId)?.poId);
  const approvedFr = s.frs.filter(
    (f) => f.kind === "FR" && f.status === "Approved" && spentOnFr(f.id, s) < frTotal(f),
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
  const submit = () => {
    if (!me) return;
    if (
      ok(
        ops.addFR({
          kind,
          reqId: po?.reqId ?? "",
          poId: po?.id ?? "",
          frId,
          date,
          expected: exp,
          lines,
          byId: me.id,
        }),
        `${kind} submitted for approval`,
      )
    ) {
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
      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          {kind === "FR" ? (
            <Sel
              label="Order (PO) *"
              value={poId}
              onChange={start}
              options={s.pos.map((p) => ({
                value: p.id,
                label: `${p.id} · ${sups.find((x) => x.id === p.supplierId)?.name ?? ""} · ${taka(poTotal(p))}`,
              }))}
            />
          ) : (
            <Sel
              label="Approved FR *"
              value={frId}
              onChange={start}
              options={approvedFr.map((f) => ({
                value: f.id,
                label: `${f.id} · ${taka(frTotal(f) - spentOnFr(f.id, s))} left`,
              }))}
            />
          )}
          <label className={lbl}>
            Requisition ID
            <input readOnly value={po?.reqId ?? ""} className={`${inputCls} bg-muted`} />
          </label>
          <DateField label="Generate date" value={date} onChange={setDate} />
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
          <button type="button" onClick={submit} className={`${btn} mt-4`}>
            Save & Submit
          </button>
        </Card>
      )}
    </OpsPage>
  );
}
export function FrListPage({ kind }: { kind: FR["kind"] }) {
  const me = useEmployee(),
    s = useOps((x) => x),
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
              ? [{ label: "Paid (SP)", cell: (f: FR) => taka(spentOnFr(f.id, s)) }]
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
                f.status === "Pending" && isFinalApprover(me?.role) && f.byId !== me?.id && me ? (
                  <span className="flex gap-1">
                    <GhostBtn
                      tone="success"
                      onClick={async () =>
                        ok(await ops.decideFR(f.id, "Approved", me.id), "Approved")
                      }
                    >
                      Approve
                    </GhostBtn>
                    <GhostBtn
                      tone="danger"
                      onClick={async () =>
                        ok(await ops.decideFR(f.id, "Rejected", me.id), "Rejected")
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
export function AuditTrailPage() {
  const list = useOps((s) => s.audit),
    nm = useEmpName();
  const [q, setQ] = useState("");
  return (
    <OpsPage
      title="Audit Trail"
      subtitle="Who did what and when, across store, procurement and transport. Entries cannot be edited."
      action={<PrintBtn />}
    >
      <Card action={<Search q={q} setQ={setQ} />}>
        <DataTable
          rowKey={(a) => a.at + a.ref + a.action}
          rows={list.filter((a) => has(q, a.ref, a.action, nm(a.byId)))}
          empty="No activity yet"
          cols={[
            {
              label: "Time",
              cell: (a) =>
                new Date(a.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }),
            },
            { label: "By", cell: (a) => <EmpCell e={{ id: a.byId, name: nm(a.byId) }} /> },
            {
              label: "Action",
              cell: (a) => <b className="text-primary">{a.action}</b>,
              primary: true,
            },
            { label: "Reference", cell: (a) => <span className="font-mono text-xs">{a.ref}</span> },
          ]}
        />
      </Card>
    </OpsPage>
  );
}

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
