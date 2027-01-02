// Store pages for customers, vendors, suppliers and products. Everything is read from and saved on the
// school server (ops-client.ts); a screen says saved only after the server did.
import { useState } from "react";
import { AlertTriangle, Boxes, Wallet } from "lucide-react";
import { Card, Pill, StatCard } from "./ui";
import { DataTable, GhostBtn, PrintBtn, inputCls } from "./forms";
import { Txt, btn, lbl } from "./finance-ui";
import { report } from "./settings-ui";
import { RowActions, Search, ServerOpsPage, has } from "./ops-shared";
import { taka } from "@/lib/portal-data";
import { trade } from "@/lib/ops-client";
import type { Party } from "@/lib/ops-rules";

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
  const [f, setF] = useState(emptyParty),
    [q, setQ] = useState(""),
    [editId, setEdit] = useState(""),
    [busy, setBusy] = useState(false);
  const up = (k: keyof typeof emptyParty) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const vendor = kind === "vendors",
    noun = vendor ? "Vendor" : "Customer";
  const add = async () => {
    setBusy(true);
    const problem = await trade.saveParty(
      vendor ? "Vendor" : "Customer",
      { ...f, name: f.name.trim() },
      editId || undefined,
    );
    setBusy(false);
    if (report(problem, editId ? `${noun} updated` : `${noun} added`)) {
      setF(emptyParty);
      setEdit("");
    }
  };
  return (
    <ServerOpsPage
      title={vendor ? "Vendor" : "Customer"}
      subtitle={
        vendor
          ? "People and shops the store buys from."
          : "People who buy from the school store. Search by mobile number at sale time."
      }
    >
      {(data) => {
        const list = data[kind];
        return (
          <>
            <Card
              title={editId ? `Edit ${noun.toLowerCase()} ${editId}` : `Add ${noun.toLowerCase()}`}
            >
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
                  <button type="button" onClick={add} disabled={busy} className={btn}>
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
                        <span className="block font-mono text-xs text-muted-foreground">
                          {p.id}
                        </span>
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
                        onDelete={async () => {
                          if (
                            report(await trade.removeParty(p.id), `${noun} deleted`) &&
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
          </>
        );
      }}
    </ServerOpsPage>
  );
}

// ===================== Store: products =====================
export function ProductInfoPage() {
  const [busy, setBusy] = useState(false);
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
  const add = async () => {
    const d = {
      name: name.trim(),
      description: desc.trim().slice(0, 120),
      sell: Math.max(0, Number(sell) || 0),
      reorder: Math.max(0, Number(reorder) || 0),
    };
    setBusy(true);
    const problem = await trade.saveProduct(d, editId || undefined);
    setBusy(false);
    if (report(problem, editId ? "Product updated" : "Product added")) reset();
  };
  return (
    <ServerOpsPage
      title="Product Info"
      subtitle="The item list for the store. Stock starts at 0 and only changes through purchases and sales."
    >
      {({ products: list }) => (
        <>
          <Card title={editId ? `Edit product ${editId}` : "Add product"}>
            <div className="grid gap-3 sm:grid-cols-5">
              <Txt label="Product name *" value={name} onChange={setName} max={80} />
              <Txt label="Description" value={desc} onChange={setDesc} />
              <Txt
                label="Selling price (৳)"
                type="number"
                value={sell}
                onChange={setSell}
                max={8}
              />
              <Txt
                label="Re-order level"
                type="number"
                value={reorder}
                onChange={setReorder}
                max={5}
              />
              <div className="flex items-end gap-2">
                <button type="button" onClick={add} disabled={busy} className={btn}>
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
                {
                  label: "Product ID",
                  cell: (p) => <span className="font-mono text-xs">{p.id}</span>,
                },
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
                  cell: (p) => (
                    <Pill tone={p.qty <= p.reorder ? "danger" : "success"}>{p.qty}</Pill>
                  ),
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
                      onDelete={async () => {
                        if (
                          report(await trade.removeProduct(p.id), "Product deleted") &&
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
        </>
      )}
    </ServerOpsPage>
  );
}
export function StoreProductsPage() {
  const [low, setLow] = useState(false);
  return (
    <ServerOpsPage
      title="Store Products"
      subtitle="Current stock with buying and selling price."
      action={<PrintBtn />}
    >
      {({ products: list }) => (
        <>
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
              rows={list.filter((p) => !low || p.qty <= p.reorder)}
              cols={[
                {
                  label: "Product ID",
                  cell: (p) => <span className="font-mono text-xs">{p.id}</span>,
                },
                {
                  label: "Item name",
                  cell: (p) => <b className="text-primary">{p.name}</b>,
                  primary: true,
                },
                { label: "Description", cell: (p) => p.description || "—" },
                {
                  label: "Qty",
                  cell: (p) => (
                    <Pill tone={p.qty <= p.reorder ? "danger" : "success"}>{p.qty}</Pill>
                  ),
                },
                { label: "Buying price", cell: (p) => taka(p.buy) },
                { label: "Selling price", cell: (p) => taka(p.sell) },
              ]}
            />
          </Card>
        </>
      )}
    </ServerOpsPage>
  );
}

export function SuppliersPage() {
  const [busy, setBusy] = useState(false);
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
    <ServerOpsPage title="Suppliers" subtitle="Approved suppliers who can quote in a CS.">
      {({ suppliers: list }) => (
        <>
          <Card title={editId ? `Edit supplier ${editId}` : "Add supplier"}>
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                <Txt
                  label="Supplier category"
                  value={f.category}
                  onChange={up("category")}
                  max={40}
                />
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
                <Txt
                  label="POC phone"
                  value={f.pocPhone}
                  onChange={up("pocPhone", true)}
                  max={11}
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const problem = await trade.saveSupplier(
                      { ...f, name: f.name.trim() },
                      editId || undefined,
                    );
                    setBusy(false);
                    if (report(problem, editId ? "Supplier updated" : "Supplier added")) {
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
                      <span className="block text-xs text-muted-foreground">
                        {s.category || "—"}
                      </span>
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
                      onDelete={async () => {
                        if (
                          report(await trade.removeSupplier(s.id), "Supplier deleted") &&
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
        </>
      )}
    </ServerOpsPage>
  );
}
