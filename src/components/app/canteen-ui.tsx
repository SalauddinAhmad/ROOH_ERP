import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ServerDataNotice } from "./finance-ui";
import { CANTEEN_FAILED, useCanteenWrite, useServerCanteen } from "./canteen-data";
import {
  checkoutFn,
  guardianCanteenFn,
  closeShiftFn,
  decideRefundFn,
  openShiftFn,
  recordStockMoveFn,
  recordTopUpFn,
  requestRefundFn,
  saveMenuItemFn,
  setWalletControlFn,
  submitSettlementFn,
} from "@/lib/canteen.functions";
import { Link } from "@tanstack/react-router";
import {
  Banknote,
  Wallet,
  ShoppingBasket,
  Package,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Check,
  X,
  Save,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ModulePage } from "./ModulePage";
import { PageHeader, Card, Pill, StatCard } from "./ui";
import { Field, SelectField, DataTable, inputCls, matches } from "./forms";
import { StudentIdLink } from "./StudentId";
import { useEmployeeCtx, usePortalStudent } from "./context";
import { customerOf, guardianCanteenView, type GuardianCanteen } from "@/lib/canteen-view";
import { can } from "@/lib/hr-store";
import {
  walletBalance,
  openShift,
  shiftTotals,
  type MenuItem,
  type Sale,
  type CanteenState,
} from "@/lib/canteen-store";
import { taka, fmtDate } from "@/lib/portal-data";
import { printPad, amountInWords, type PadDoc } from "@/lib/print-pad";
import menuPhoto from "@/assets/canteen-menu.jpg";
import { dateOf, today } from "@/lib/dates";

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <ModulePage
      title={title}
      perm="module.canteen"
      section="canteen"
      sectionLabel="Canteen & Cafeteria"
    >
      {children}
    </ModulePage>
  );
}
function Loading({
  title,
  error,
  retry,
}: {
  title: string;
  error: string | null;
  retry: () => void;
}) {
  return (
    <Frame title={title}>
      {error ? (
        <ServerDataNotice message={error} onRetry={retry} />
      ) : (
        <p className="text-sm text-muted-foreground">Loading canteen records…</p>
      )}
    </Frame>
  );
}
function WriteError({ message, onReload }: { message: string | null; onReload: () => void }) {
  return message ? (
    <ServerDataNotice message={message} onRetry={onReload} retryLabel="Refresh records" />
  ) : null;
}
function Customer({ id }: { id: string }) {
  return id.startsWith("EMP-") ? (
    <span className="font-mono text-xs">{id}</span>
  ) : id ? (
    <StudentIdLink id={id} />
  ) : (
    <span className="text-muted-foreground">Walk-in</span>
  );
}
function receiptDoc(sale: Sale): PadDoc {
  return {
    title: `Canteen receipt · ${sale.id}`,
    subtitle: `${fmtDate(dateOf(sale.date))} · ${sale.personId || "Walk-in"} · ${sale.mode}`,
    tables: [
      [
        ["Item", "Qty", "Unit price", "Amount"],
        ...sale.lines.map((l) => [l.name, String(l.qty), taka(l.price), taka(l.qty * l.price)]),
        ["Total", "", "", taka(sale.total)],
        ["Received", "", "", taka(sale.tendered)],
        ["Change", "", "", taka(sale.change)],
      ],
      [
        ["Amount in words", amountInWords(sale.total)],
        ["Cashier", sale.byId],
        ["Status", sale.refunded ? "Refunded" : "Paid"],
      ],
    ],
    signatures: ["Cashier", "Customer"],
  };
}

export function CanteenPosPage() {
  const emp = useEmployeeCtx(),
    { s, error, reload, customers } = useServerCanteen(),
    { send, busy, writeError, setWriteError } = useCanteenWrite(reload);
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState("All"),
    [cart, setCart] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<"Cash" | "Wallet">("Cash"),
    [personId, setPersonId] = useState(""),
    [cash, setCash] = useState("");
  // The completed sale is read back from the server records when its receipt ID arrives.
  const [receiptId, setReceiptId] = useState<string | null>(null);
  if (!s)
    return <Loading title="Canteen · Point of Sale" error={error} retry={() => void reload()} />;
  const shift = openShift(emp.id, s);
  const categories = ["All", ...new Set(s.items.filter((i) => i.active).map((i) => i.category))];
  const person = customerOf(customers, personId);
  const lines = Object.entries(cart).flatMap(([id, qty]) => {
    const item = s.items.find((i) => i.id === id);
    return item && qty ? [{ item, qty }] : [];
  });
  const total = lines.reduce((n, l) => n + l.item.price * l.qty, 0);
  const permitted = can(emp, "canteen.sell");
  function add(i: MenuItem, delta: number) {
    const qty = Math.max(0, (cart[i.id] ?? 0) + delta);
    if (qty > i.stock) return void toast.error("Not enough stock");
    setCart({ ...cart, [i.id]: qty });
  }
  async function checkout() {
    const sale = {
      cart: lines.map((l) => ({ itemId: l.item.id, qty: l.qty })),
      mode,
      personId: personId.trim(),
      tendered: mode === "Cash" ? Number(cash) || 0 : 0,
    };
    const r = await send(sale, (idempotencyKey) =>
      checkoutFn({ data: { ...sale, idempotencyKey } }),
    );
    if (r?.ok) {
      toast.success("Sale completed");
      setReceiptId(r.id ?? null);
      setCart({});
      setCash("");
    }
  }
  const completed = receiptId ? (s.sales.find((x) => x.id === receiptId) ?? null) : null;
  return (
    <Frame title="Canteen · Point of Sale">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="size-5 text-brand" />
          <Pill tone={shift ? "success" : "neutral"}>
            {shift ? `Open · ${shift.id}` : "Shift closed"}
          </Pill>
          <span className="text-xs text-muted-foreground">{emp.id}</span>
        </div>
        <Button asChild variant="outline">
          <Link to="/staff/canteen/shifts">
            <Banknote /> Cash shift
          </Link>
        </Button>
      </div>
      {!permitted && (
        <p className="text-sm text-destructive">
          POS permission has not been assigned to your role.
        </p>
      )}
      <WriteError
        message={writeError}
        onReload={() => {
          setWriteError(null);
          void reload();
        }}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <input
            aria-label="Search menu"
            placeholder="Search menu…"
            className={inputCls}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Button
                key={c}
                variant={category === c ? "default" : "outline"}
                onClick={() => setCategory(c)}
              >
                {c}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            {s.items
              .filter(
                (i) =>
                  i.active &&
                  (category === "All" || category === i.category) &&
                  matches(query, i.name, i.category),
              )
              .map((i) => (
                <Button
                  key={i.id}
                  variant="outline"
                  disabled={!permitted || !shift || i.stock === 0}
                  title={
                    !permitted
                      ? "POS permission required"
                      : !shift
                        ? "Open a cash shift to start selling"
                        : i.stock === 0
                          ? "Out of stock"
                          : `Add ${i.name}`
                  }
                  onClick={() => add(i, 1)}
                  className="h-auto min-w-0 flex-col items-stretch gap-0 overflow-hidden rounded-2xl p-0 text-left whitespace-normal disabled:opacity-100"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                    <img
                      src={menuPhoto}
                      alt={i.name}
                      width={1024}
                      height={1024}
                      loading="lazy"
                      className={`absolute h-[200%] w-[200%] max-w-none object-cover ${i.image % 2 ? "right-0" : "left-0"} ${i.image >= 2 ? "bottom-0" : "top-0"}`}
                    />
                  </div>
                  <div className="space-y-1 p-3">
                    <span className="block text-sm font-semibold">{i.name}</span>
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-bold text-brand">{taka(i.price)}</span>
                      <span
                        className={`text-xs ${i.stock <= i.reorder ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {i.stock} left
                      </span>
                    </div>
                    {i.allergens && (
                      <span className="block text-[10px] text-muted-foreground">{i.allergens}</span>
                    )}
                  </div>
                </Button>
              ))}
          </div>
        </div>
        <Card title="Current order" className="lg:sticky lg:top-24">
          <div className="space-y-4">
            <Field
              label="Student / Employee ID"
              name="personId"
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              placeholder={mode === "Cash" ? "Optional for walk-in" : "Required for wallet"}
            />
            {person && (
              <div className="border-b pb-3 text-sm">
                <b>{person.name}</b>
                <p className="text-xs text-muted-foreground">
                  {person.kind} · Balance {taka(walletBalance(person.id, s))}
                </p>
              </div>
            )}
            <div className="min-h-24 divide-y">
              {!lines.length && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Your basket is empty
                </p>
              )}
              {lines.map(({ item, qty }) => (
                <div key={item.id} className="flex items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{taka(item.price * qty)}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Remove one ${item.name}`}
                    onClick={() => add(item, -1)}
                  >
                    <Minus />
                  </Button>
                  <span className="w-5 text-center text-sm">{qty}</span>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Add one ${item.name}`}
                    onClick={() => add(item, 1)}
                  >
                    <Plus />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex justify-between border-t pt-3 text-lg font-bold text-primary">
              <span>Total</span>
              <span>{taka(total)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["Cash", "Wallet"] as const).map((m) => (
                <Button
                  key={m}
                  variant={mode === m ? "default" : "outline"}
                  onClick={() => setMode(m)}
                >
                  {m === "Cash" ? <Banknote /> : <Wallet />}
                  {m}
                </Button>
              ))}
            </div>
            {mode === "Cash" && (
              <>
                <Field
                  label="Cash received"
                  name="cash"
                  type="number"
                  min="0"
                  step="0.01"
                  value={cash}
                  onChange={(e) => setCash(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Change: {taka(Math.max(0, Number(cash) - total))}
                </p>
              </>
            )}
            <Button
              className="h-12 w-full bg-brand text-brand-foreground hover:bg-brand/90"
              disabled={busy || !permitted || !shift || !lines.length}
              onClick={() => void checkout()}
            >
              <Check /> Complete sale · {taka(total)}
            </Button>
            <Button
              variant="ghost"
              disabled={!lines.length}
              onClick={() => setCart({})}
              className="w-full"
            >
              <X /> Clear basket
            </Button>
          </div>
        </Card>
      </div>
      <Dialog
        open={!!completed}
        onOpenChange={(on) => {
          if (!on) setReceiptId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sale complete</DialogTitle>
            <DialogDescription>{completed?.id}</DialogDescription>
          </DialogHeader>
          {completed && (
            <>
              <div className="space-y-2">
                {completed.lines.map((l) => (
                  <div className="flex justify-between text-sm" key={l.itemId}>
                    <span>
                      {l.qty} × {l.name}
                    </span>
                    <b>{taka(l.qty * l.price)}</b>
                  </div>
                ))}
                <p className="border-t pt-3 text-lg font-bold">Total {taka(completed.total)}</p>
                <p className="text-sm">
                  {completed.mode} · Change {taka(completed.change)}
                </p>
              </div>
              <Button onClick={() => printPad(receiptDoc(completed))}>
                <Printer /> Print receipt
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Frame>
  );
}

export function CanteenItemsPage() {
  const emp = useEmployeeCtx(),
    { s, error, reload } = useServerCanteen(),
    { send, busy, writeError } = useCanteenWrite(reload),
    [edit, setEdit] = useState<MenuItem | null>(null),
    [show, setShow] = useState(false);
  if (!s) return <Loading title="Canteen · Menu Items" error={error} retry={() => void reload()} />;
  const allowed = can(emp, "canteen.stock");
  return (
    <Frame title="Canteen · Menu Items">
      <div className="flex justify-end">
        {allowed && (
          <Button
            onClick={() => {
              setEdit(null);
              setShow(true);
            }}
          >
            <Plus /> Add item
          </Button>
        )}
      </div>
      <Card>
        <DataTable
          rows={s.items}
          rowKey={(i) => i.id}
          cols={[
            {
              label: "Item",
              primary: true,
              cell: (i) => (
                <>
                  <b>{i.name}</b>
                  <p className="text-xs text-muted-foreground">
                    {i.id} · {i.allergens || "No allergens recorded"}
                  </p>
                </>
              ),
            },
            { label: "Category", cell: (i) => i.category },
            { label: "Price / cost", cell: (i) => `${taka(i.price)} / ${taka(i.cost)}` },
            {
              label: "Stock / reorder",
              cell: (i) => (
                <Pill tone={i.stock <= i.reorder ? "danger" : "success"}>
                  {i.stock} / {i.reorder}
                </Pill>
              ),
            },
            { label: "Status", cell: (i) => (i.active ? "Available" : "Archived") },
            {
              label: "Action",
              cell: (i) =>
                allowed && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEdit(i);
                      setShow(true);
                    }}
                  >
                    Edit
                  </Button>
                ),
            },
          ]}
        />
      </Card>
      <Dialog open={show} onOpenChange={setShow}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{edit ? "Edit menu item" : "Add menu item"}</DialogTitle>
            <DialogDescription>Menu, pricing and availability</DialogDescription>
          </DialogHeader>
          <form
            key={edit?.id ?? "new"}
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const item = {
                ...(edit ? { id: edit.id } : {}),
                name: String(f.get("name")),
                category: String(f.get("category")),
                price: Number(f.get("price")),
                cost: Number(f.get("cost")),
                reorder: Number(f.get("reorder")),
                allergens: String(f.get("allergens")),
                active: f.get("active") === "on",
              };
              if (await send(item, () => saveMenuItemFn({ data: item }))) {
                toast.success("Menu saved");
                setShow(false);
              }
            }}
          >
            <WriteError message={writeError} onReload={() => void reload()} />
            <Field label="Item name" name="name" required defaultValue={edit?.name} />
            <Field label="Category" name="category" required defaultValue={edit?.category} />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Selling price"
                name="price"
                type="number"
                min="0.01"
                step="0.01"
                required
                defaultValue={edit?.price}
              />
              <Field
                label="Unit cost"
                name="cost"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={edit?.cost ?? 0}
              />
            </div>
            <Field
              label="Reorder quantity"
              name="reorder"
              type="number"
              min="0"
              step="1"
              required
              defaultValue={edit?.reorder ?? 5}
            />
            <Field label="Allergens" name="allergens" defaultValue={edit?.allergens ?? ""} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={edit?.active ?? true} />{" "}
              Available at counter
            </label>
            <Button type="submit" disabled={busy}>
              <Save /> Save menu item
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Frame>
  );
}

export function CanteenStockPage() {
  const emp = useEmployeeCtx(),
    { s, error, reload } = useServerCanteen(),
    { send, busy, writeError } = useCanteenWrite(reload);
  if (!s)
    return <Loading title="Canteen · Stock Movements" error={error} retry={() => void reload()} />;
  return (
    <Frame title="Canteen · Stock Movements">
      <WriteError message={writeError} onReload={() => void reload()} />
      {can(emp, "canteen.stock") && (
        <Card title="Receive / waste / physical count">
          <form
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              const kind = String(f.get("kind"));
              if (kind !== "Receive" && kind !== "Waste" && kind !== "Count") return;
              const move = {
                itemId: String(f.get("item")),
                kind: kind as "Receive" | "Waste" | "Count",
                qty: Number(f.get("qty")),
                ref: String(f.get("ref")),
              };
              if (
                await send(move, (idempotencyKey) =>
                  recordStockMoveFn({ data: { ...move, idempotencyKey } }),
                )
              ) {
                toast.success("Stock updated");
                form.reset();
              }
            }}
          >
            <SelectField
              name="item"
              label="Menu item"
              required
              options={s.items.map((i) => ({ value: i.id, label: `${i.name} · ${i.stock} left` }))}
            />
            <SelectField
              label="Movement"
              name="kind"
              required
              options={[
                { value: "Receive", label: "Receive from store" },
                { value: "Waste", label: "Waste / expired" },
                { value: "Count", label: "Physical stock count" },
              ]}
              defaultValue="Receive"
            />
            <Field
              label="Quantity / counted total"
              name="qty"
              type="number"
              step="1"
              min="0"
              required
            />
            <Field label="Store slip / reason" name="ref" required />
            <Button type="submit" disabled={busy}>
              <Package /> Record movement
            </Button>
          </form>
        </Card>
      )}
      <Card title="Movement history">
        <DataTable
          rows={s.moves}
          rowKey={(m) => m.id}
          cols={[
            { label: "Reference", primary: true, cell: (m) => m.id },
            { label: "Date", cell: (m) => fmtDate(dateOf(m.date)) },
            {
              label: "Item",
              cell: (m) => s.items.find((i) => i.id === m.itemId)?.name ?? m.itemId,
            },
            { label: "Type", cell: (m) => m.kind },
            { label: "Quantity", cell: (m) => `${m.qty > 0 ? "+" : ""}${m.qty}` },
            { label: "Slip / reason", cell: (m) => m.ref },
            { label: "Employee ID", cell: (m) => m.byId },
          ]}
        />
      </Card>
    </Frame>
  );
}

export function CanteenWalletsPage() {
  const emp = useEmployeeCtx(),
    { s, error, reload, customers: all } = useServerCanteen(),
    { send, busy, writeError } = useCanteenWrite(reload),
    [id, setId] = useState("");
  if (!s) return <Loading title="Canteen · ID Wallets" error={error} retry={() => void reload()} />;
  const p = customerOf(all, id),
    w = s.wallets.find((x) => x.personId === p?.id);
  return (
    <Frame title="Canteen · ID Wallets">
      <WriteError message={writeError} onReload={() => void reload()} />
      <Card title="Select customer">
        <label className="block space-y-2 text-xs font-semibold text-muted-foreground">
          Student / Employee ID
          <select
            aria-label="Wallet customer"
            value={id}
            className={inputCls}
            onChange={(e) => setId(e.target.value)}
          >
            <option value="">Select customer</option>
            {all.map((x) => (
              <option value={x.id} key={x.id}>
                {x.id} · {x.name}
              </option>
            ))}
          </select>
        </label>
      </Card>
      {p && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard icon={Wallet} label="Wallet balance" value={taka(walletBalance(p.id, s))} />
            <StatCard
              icon={ShoppingBasket}
              label="Purchases"
              value={String(s.sales.filter((x) => x.personId === p.id && !x.refunded).length)}
            />
          </div>
          {(can(emp, "canteen.topup") || can(emp, "canteen.wallet")) && (
            <div className="grid gap-5 lg:grid-cols-2">
              {can(emp, "canteen.topup") && (
                <Card title="Cash recharge">
                  <form
                    className="space-y-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const f = new FormData(form);
                      const topUp = {
                        personId: p.id,
                        amount: Number(f.get("amount")),
                        reference: String(f.get("ref")),
                      };
                      if (
                        await send(topUp, (idempotencyKey) =>
                          recordTopUpFn({ data: { ...topUp, idempotencyKey } }),
                        )
                      ) {
                        toast.success("Wallet recharged");
                        form.reset();
                      }
                    }}
                  >
                    <Field
                      label="Cash received"
                      name="amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                    />
                    <Field label="Recharge receipt reference" name="ref" required />
                    <Button type="submit" disabled={busy}>
                      <Plus /> Recharge wallet
                    </Button>
                  </form>
                </Card>
              )}
              {can(emp, "canteen.wallet") && (
                <Card title="Spending controls">
                  <form
                    key={p.id}
                    className="space-y-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const controls = {
                        personId: p.id,
                        frozen: f.get("frozen") === "on",
                        dailyLimit: Number(f.get("limit")),
                        blockedItems: f.getAll("blocked").map(String),
                      };
                      if (await send(controls, () => setWalletControlFn({ data: controls })))
                        toast.success("Wallet controls saved");
                    }}
                  >
                    <Field
                      label="Daily wallet spending limit (0 = no limit)"
                      name="limit"
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue={w?.dailyLimit ?? 0}
                    />
                    <label className="flex items-center gap-2 text-sm">
                      <input name="frozen" type="checkbox" defaultChecked={w?.frozen ?? false} />{" "}
                      Freeze wallet
                    </label>
                    <p className="text-xs font-semibold text-muted-foreground">
                      Blocked food items
                    </p>
                    {s.items.map((i) => (
                      <label key={i.id} className="flex items-center gap-2 text-sm">
                        <input
                          name="blocked"
                          value={i.id}
                          type="checkbox"
                          defaultChecked={w?.blockedItems.includes(i.id) ?? false}
                        />
                        {i.name}
                      </label>
                    ))}
                    <Button type="submit" disabled={busy}>
                      <Save /> Save controls
                    </Button>
                  </form>
                </Card>
              )}
            </div>
          )}
          <CanteenHistory personId={p.id} s={s} />
        </>
      )}
      <Card title="Wallet register">
        <DataTable
          rows={all.filter(
            (x) =>
              s.entries.some((e) => e.personId === x.id) ||
              s.wallets.some((w) => w.personId === x.id),
          )}
          rowKey={(x) => x.id}
          cols={[
            { label: "ID", primary: true, cell: (x) => <Customer id={x.id} /> },
            { label: "Name", cell: (x) => x.name },
            { label: "Balance", cell: (x) => taka(walletBalance(x.id, s)) },
            {
              label: "Status",
              cell: (x) =>
                s.wallets.find((w) => w.personId === x.id)?.frozen ? "Frozen" : "Active",
            },
            {
              label: "Action",
              cell: (x) => (
                <Button variant="outline" onClick={() => setId(x.id)}>
                  View wallet
                </Button>
              ),
            },
          ]}
        />
      </Card>
    </Frame>
  );
}

export function CanteenSalesPage() {
  const emp = useEmployeeCtx(),
    { s, error, reload } = useServerCanteen(),
    { send, busy, writeError } = useCanteenWrite(reload),
    [refund, setRefund] = useState<Sale | null>(null);
  if (!s)
    return <Loading title="Canteen · Sales & Refunds" error={error} retry={() => void reload()} />;
  async function decide(id: string, approve: boolean) {
    const data = { refundId: id, decision: approve ? ("Approve" as const) : ("Reject" as const) };
    if (await send(data, () => decideRefundFn({ data })))
      toast.success(approve ? "Refund approved" : "Refund rejected");
  }
  return (
    <Frame title="Canteen · Sales & Refunds">
      <WriteError message={writeError} onReload={() => void reload()} />
      <Card title="Sales register">
        <DataTable
          rows={s.sales}
          rowKey={(x) => x.id}
          cols={[
            {
              label: "Receipt",
              primary: true,
              cell: (x) => (
                <>
                  <b>{x.id}</b>
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(dateOf(x.date))} · {x.byId}
                  </p>
                </>
              ),
            },
            { label: "Customer ID", cell: (x) => <Customer id={x.personId} /> },
            { label: "Items", cell: (x) => x.lines.map((l) => `${l.qty} × ${l.name}`).join(", ") },
            { label: "Payment", cell: (x) => `${x.mode} · ${taka(x.total)}` },
            {
              label: "Status",
              cell: (x) => (
                <Pill tone={x.refunded ? "danger" : "success"}>
                  {x.refunded ? "Refunded" : "Paid"}
                </Pill>
              ),
            },
            {
              label: "Action",
              cell: (x) => (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Print ${x.id}`}
                    onClick={() => printPad(receiptDoc(x))}
                  >
                    <Printer />
                  </Button>
                  {can(emp, "canteen.sell") && !x.refunded && (
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Request refund ${x.id}`}
                      onClick={() => setRefund(x)}
                    >
                      <RotateCcw />
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </Card>
      <Card title="Refund requests">
        <DataTable
          rows={s.refunds}
          rowKey={(r) => r.id}
          cols={[
            { label: "Receipt", primary: true, cell: (r) => r.saleId },
            {
              label: "Reason",
              cell: (r) => `${r.reason} · ${r.restock ? "Return to stock" : "No restock"}`,
            },
            { label: "Requested by", cell: (r) => r.byId },
            { label: "Status", cell: (r) => <Pill>{r.status}</Pill> },
            {
              label: "Decision",
              cell: (r) =>
                r.status === "Pending" && can(emp, "canteen.refund") ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => void decide(r.id, true)}
                    >
                      <Check />
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => void decide(r.id, false)}
                    >
                      <X />
                      Reject
                    </Button>
                  </div>
                ) : (
                  (r.decidedBy ?? "Awaiting independent approval")
                ),
            },
          ]}
        />
      </Card>
      <Dialog
        open={!!refund}
        onOpenChange={(on) => {
          if (!on) setRefund(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request full refund</DialogTitle>
            <DialogDescription>
              {refund?.id} · {taka(refund?.total ?? 0)}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!refund) return;
              const f = new FormData(e.currentTarget);
              const data = {
                saleId: refund.id,
                reason: String(f.get("reason")),
                restock: f.get("restock") === "on",
              };
              if (await send(data, () => requestRefundFn({ data }))) {
                toast.success("Refund submitted for independent approval");
                setRefund(null);
              }
            }}
          >
            <WriteError message={writeError} onReload={() => void reload()} />
            <Field label="Refund reason" name="reason" required />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="restock" /> Unopened / safe food returned to stock
            </label>
            <Button type="submit" disabled={busy}>
              <RotateCcw /> Submit refund request
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Frame>
  );
}

export function CanteenShiftsPage() {
  const emp = useEmployeeCtx(),
    { s, error, reload } = useServerCanteen(),
    { send, busy, writeError } = useCanteenWrite(reload);
  if (!s)
    return <Loading title="Canteen · Cash Shifts" error={error} retry={() => void reload()} />;
  const shift = openShift(emp.id, s),
    totals = shift ? shiftTotals(shift, s) : null;
  return (
    <Frame title="Canteen · Cash Shifts">
      <WriteError message={writeError} onReload={() => void reload()} />
      {can(emp, "canteen.sell") && (
        <Card title={shift ? "Close current shift" : "Open cash shift"}>
          <form
            className="grid gap-3 sm:grid-cols-3"
            key={shift?.id ?? "open"}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const cash = Number(f.get("cash")),
                note = String(f.get("note"));
              if (shift) {
                const close = {
                  shiftId: shift.id,
                  counted: cash,
                  note,
                  seenExpected: totals?.expected ?? 0,
                };
                if (
                  await send(close, (idempotencyKey) =>
                    closeShiftFn({ data: { ...close, idempotencyKey } }),
                  )
                )
                  toast.success("Shift closed");
              } else {
                const open = { opening: cash };
                if (
                  await send(open, (idempotencyKey) =>
                    openShiftFn({ data: { ...open, idempotencyKey } }),
                  )
                )
                  toast.success("Shift opened");
              }
            }}
          >
            {totals && (
              <p className="text-sm sm:col-span-3">
                Opening {taka(shift?.opening ?? 0)} · Cash sales {taka(totals.cashSales)} ·
                Recharges {taka(totals.recharges)} · Refunds {taka(totals.refunds)} ·{" "}
                <b>Expected {taka(totals.expected)}</b>
              </p>
            )}
            <Field
              label={shift ? "Counted cash" : "Opening float"}
              name="cash"
              type="number"
              min="0"
              step="0.01"
              required
            />
            <Field label="Cash difference note" name="note" />
            <Button type="submit" className="self-end" disabled={busy}>
              <Banknote />
              {shift ? "Close shift" : "Open shift"}
            </Button>
          </form>
        </Card>
      )}
      <Card title="Shift register">
        <DataTable
          rows={s.shifts.filter((x) => x.byId === emp.id || can(emp, "canteen.reports"))}
          rowKey={(x) => x.id}
          cols={[
            {
              label: "Shift",
              primary: true,
              cell: (x) => (
                <>
                  <b>{x.id}</b>
                  <p className="text-xs text-muted-foreground">
                    {x.byId} · {fmtDate(dateOf(x.openedAt))}
                  </p>
                </>
              ),
            },
            { label: "Opening", cell: (x) => taka(x.opening) },
            { label: "Expected", cell: (x) => taka(x.expected ?? shiftTotals(x, s).expected) },
            {
              label: "Counted / difference",
              cell: (x) =>
                x.closedAt ? `${taka(x.counted ?? 0)} / ${taka(x.difference ?? 0)}` : "—",
            },
            {
              label: "Status",
              cell: (x) => (
                <Pill tone={x.closedAt ? "neutral" : "success"}>
                  {x.closedAt ? "Closed" : "Open"}
                </Pill>
              ),
            },
            {
              label: "Accounts",
              cell: (x) => {
                if (x.settlementStatus === "Approved") return "Approved by Accounts";
                if (x.settlementStatus === "Pending")
                  return "Submitted · pending Accounts approval";
                const rejected = x.settlementStatus === "Rejected";
                // The server refuses these; say why rather than offer a button that cannot work.
                if (x.closedAt && (x.difference ?? 0) !== 0)
                  return "Cash difference · take it up with Accounts";
                const office = can(emp, "canteen.reports") && can(emp, "finance.entry");
                if (!x.closedAt || !can(emp, "canteen.settle") || (x.byId !== emp.id && !office))
                  return rejected ? "Rejected by Accounts" : "Not submitted";
                return (
                  <div className="flex flex-wrap items-center gap-2">
                    {rejected && <span>Rejected by Accounts</span>}
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={async () => {
                        const settlement = { shiftId: x.id };
                        if (
                          await send(
                            { ...settlement, previous: x.financeRef ?? null },
                            (idempotencyKey) =>
                              submitSettlementFn({ data: { ...settlement, idempotencyKey } }),
                          )
                        )
                          toast.success("Settlement sent to Accounts approval");
                      }}
                    >
                      Submit settlement
                    </Button>
                  </div>
                );
              },
            },
          ]}
        />
      </Card>
    </Frame>
  );
}

export function CanteenReportsPage() {
  const emp = useEmployeeCtx(),
    { s, error, reload } = useServerCanteen(),
    [from, setFrom] = useState(today().slice(0, 7) + "-01"),
    [to, setTo] = useState(today());
  if (!s) return <Loading title="Canteen · Reports" error={error} retry={() => void reload()} />;
  const sales = s.sales.filter((x) => dateOf(x.date) >= from && dateOf(x.date) <= to);
  const refunds = s.refunds.filter(
    (r) => r.status === "Approved" && dateOf(r.date ?? "") >= from && dateOf(r.date ?? "") <= to,
  );
  const refundSales = refunds.flatMap((r) => {
    const sale = s.sales.find((x) => x.id === r.saleId);
    return sale ? [sale] : [];
  });
  const revenue =
    sales.reduce((n, x) => n + x.total, 0) - refundSales.reduce((n, x) => n + x.total, 0);
  const costs =
    sales.reduce((n, x) => n + x.lines.reduce((a, l) => a + l.cost * l.qty, 0), 0) -
    refunds
      .filter((r) => r.restock)
      .reduce(
        (n, r) =>
          n +
          (s.sales.find((x) => x.id === r.saleId)?.lines.reduce((a, l) => a + l.cost * l.qty, 0) ??
            0),
        0,
      );
  if (!can(emp, "canteen.reports"))
    return (
      <Frame title="Canteen Reports">
        <p className="text-sm text-destructive">
          Reports permission has not been assigned to your role.
        </p>
      </Frame>
    );
  return (
    <Frame title="Canteen · Reports">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const a = String(f.get("from")),
            b = String(f.get("to"));
          if (a > b) return void toast.error("Start date cannot be after end date");
          setFrom(a);
          setTo(b);
        }}
      >
        <Field label="Report start" name="from" type="date" defaultValue={from} />
        <Field label="Report end" name="to" type="date" defaultValue={to} />
        <Button type="submit">Apply period</Button>
      </form>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Banknote} label="Net food sales" value={taka(revenue)} />
        <StatCard icon={ShoppingBasket} label="Sales receipts" value={String(sales.length)} />
        <StatCard icon={UtensilsCrossed} label="Food margin" value={taka(revenue - costs)} />
        <StatCard
          icon={Wallet}
          label="Prepaid wallet liability"
          value={taka(s.entries.reduce((n, e) => n + e.amount, 0))}
          sub="Current outstanding balances"
        />
      </div>
      <Card title="Item performance">
        <DataTable
          rows={s.items.map((i) => {
            const qty =
              sales.reduce((n, x) => n + (x.lines.find((l) => l.itemId === i.id)?.qty ?? 0), 0) -
              refundSales.reduce(
                (n, x) => n + (x.lines.find((l) => l.itemId === i.id)?.qty ?? 0),
                0,
              );
            return { ...i, qty };
          })}
          rowKey={(i) => i.id}
          cols={[
            { label: "Menu item", primary: true, cell: (i) => i.name },
            { label: "Net units sold", cell: (i) => i.qty },
            { label: "Current stock", cell: (i) => i.stock },
            { label: "Stock cost value", cell: (i) => taka(i.stock * i.cost) },
            {
              label: "Reorder",
              cell: (i) =>
                i.stock <= i.reorder ? (
                  <Pill tone="danger">Reorder</Pill>
                ) : (
                  <Pill tone="success">Healthy</Pill>
                ),
            },
          ]}
        />
      </Card>
      <Card title="Waste register">
        <DataTable
          rows={s.moves.filter(
            (m) => m.kind === "Waste" && dateOf(m.date) >= from && dateOf(m.date) <= to,
          )}
          rowKey={(m) => m.id}
          cols={[
            {
              label: "Item",
              primary: true,
              cell: (m) => s.items.find((i) => i.id === m.itemId)?.name ?? m.itemId,
            },
            { label: "Units wasted", cell: (m) => -m.qty },
            { label: "Reason", cell: (m) => m.ref },
            { label: "Employee ID", cell: (m) => m.byId },
          ]}
        />
      </Card>
    </Frame>
  );
}

export function CanteenHistory({
  personId,
  s,
}: {
  personId: string;
  s: Pick<CanteenState, "entries" | "sales">;
}) {
  return (
    <div className="space-y-5">
      <Card title="Wallet transactions">
        <DataTable
          rows={s.entries.filter((x) => x.personId === personId)}
          rowKey={(x) => x.id}
          cols={[
            { label: "Reference", primary: true, cell: (x) => x.ref },
            { label: "Date", cell: (x) => fmtDate(dateOf(x.date)) },
            { label: "Type", cell: (x) => x.kind },
            { label: "Amount", cell: (x) => taka(x.amount) },
          ]}
        />
      </Card>
      <Card title="Food purchase history">
        <DataTable
          rows={s.sales.filter((x) => x.personId === personId)}
          rowKey={(x) => x.id}
          cols={[
            { label: "Receipt", primary: true, cell: (x) => x.id },
            { label: "Date", cell: (x) => fmtDate(dateOf(x.date)) },
            { label: "Items", cell: (x) => x.lines.map((l) => `${l.qty} × ${l.name}`).join(", ") },
            { label: "Payment", cell: (x) => `${x.mode} · ${taka(x.total)}` },
            { label: "Status", cell: (x) => (x.refunded ? "Refunded" : "Paid") },
          ]}
        />
      </Card>
    </div>
  );
}
export function CanteenStudentRecord({ id }: { id: string }) {
  const { s, error, reload, moneyView } = useServerCanteen();
  if (error) return <ServerDataNotice message={error} onRetry={() => void reload()} />;
  if (!s) return <p className="text-sm text-muted-foreground">Loading canteen records…</p>;
  if (!moneyView)
    return <p className="text-sm text-muted-foreground">Your role cannot view canteen wallets.</p>;
  const w = s.wallets.find((x) => x.personId === id);
  return <WalletView id={id} s={s} frozen={!!w?.frozen} dailyLimit={w?.dailyLimit ?? 0} />;
}
/** One person's balance, limit and history, on the staff record and in the guardian portal. */
function WalletView({
  id,
  s,
  frozen,
  dailyLimit,
}: {
  id: string;
  s: Pick<CanteenState, "entries" | "sales">;
  frozen: boolean;
  dailyLimit: number;
}) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={Wallet}
          label="Canteen wallet"
          value={taka(walletBalance(id, s))}
          sub={frozen ? "Wallet frozen" : "Prepaid balance"}
        />
        <StatCard
          icon={ShoppingBasket}
          label="Daily wallet limit"
          value={dailyLimit ? taka(dailyLimit) : "Not set"}
        />
      </div>
      <CanteenHistory personId={id} s={s} />
    </div>
  );
}
export function PortalCanteenPage() {
  const student = usePortalStudent();
  const [data, setData] = useState<GuardianCanteen | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const next = await guardianCanteenFn();
      setData(next);
      setFailed(!next);
    } catch {
      setData(null);
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="space-y-5">
      <PageHeader title="Canteen" />
      {failed ? (
        <ServerDataNotice message={CANTEEN_FAILED} onRetry={() => void load()} />
      ) : data?.studentId === student.id ? (
        <WalletView
          id={student.id}
          s={guardianCanteenView(data)}
          frozen={data.frozen}
          dailyLimit={data.dailyLimit}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Loading canteen records…</p>
      )}
    </div>
  );
}
