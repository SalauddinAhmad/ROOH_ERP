// Browser demo boundary. The school API must atomically enforce these checks and transactions.
import { createBrowserStore } from "./browser-store";
import { can, getEmployee, getHR, approvalCheck, type Permission } from "./hr-store";
import { getStudents, fullName } from "./student-store";
import { closedDate, submitServerIncome } from "./finance-store";
import { dateOf, today } from "./dates";

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  reorder: number;
  allergens: string;
  active: boolean;
  image: number;
}
export interface Wallet {
  personId: string;
  studentId?: string;
  frozen: boolean;
  dailyLimit: number;
  blockedItems: string[];
}
export interface WalletEntry {
  id: string;
  personId: string;
  studentId?: string;
  date: string;
  amount: number;
  kind: "Recharge" | "Purchase" | "Refund";
  ref: string;
  byId: string;
  shiftId: string;
}
export interface StockMove {
  id: string;
  itemId: string;
  date: string;
  qty: number;
  kind: "Receive" | "Waste" | "Count" | "Sale" | "Refund";
  ref: string;
  byId: string;
}
export interface SaleLine {
  itemId: string;
  name: string;
  qty: number;
  price: number;
  cost: number;
}
export interface Sale {
  id: string;
  date: string;
  personId: string;
  studentId?: string;
  mode: "Cash" | "Wallet";
  lines: SaleLine[];
  total: number;
  tendered: number;
  change: number;
  shiftId: string;
  byId: string;
  refunded: boolean;
}
export interface Refund {
  id: string;
  saleId: string;
  reason: string;
  restock: boolean;
  byId: string;
  status: "Pending" | "Approved" | "Rejected";
  decidedBy?: string;
  date?: string;
  shiftId?: string | undefined;
}
export interface Shift {
  id: string;
  byId: string;
  openedAt: string;
  opening: number;
  closedAt?: string;
  counted?: number;
  expected?: number;
  difference?: number;
  note?: string;
  financeRef?: string;
  /** Set on server shifts: where the cash hand-over to Accounts stands. */
  settlementStatus?: "None" | "Pending" | "Approved" | "Rejected";
}
export interface CanteenState {
  items: MenuItem[];
  wallets: Wallet[];
  entries: WalletEntry[];
  sales: Sale[];
  moves: StockMove[];
  refunds: Refund[];
  shifts: Shift[];
  seq: number;
}
export type Result = { ok: true; id?: string } | { ok: false; error: string };
const seed = (): CanteenState => ({
  seq: 0,
  wallets: [],
  entries: [],
  sales: [],
  moves: [],
  refunds: [],
  shifts: [],
  items: [
    {
      id: "FOOD-001",
      name: "Chicken sandwich",
      category: "Snacks",
      price: 80,
      cost: 50,
      stock: 0,
      reorder: 5,
      allergens: "Wheat, egg",
      active: true,
      image: 0,
    },
    {
      id: "FOOD-002",
      name: "Chicken rice bowl",
      category: "Lunch",
      price: 150,
      cost: 100,
      stock: 0,
      reorder: 5,
      allergens: "",
      active: true,
      image: 1,
    },
    {
      id: "FOOD-003",
      name: "Vegetable samosa",
      category: "Snacks",
      price: 25,
      cost: 15,
      stock: 0,
      reorder: 10,
      allergens: "Wheat",
      active: true,
      image: 2,
    },
    {
      id: "FOOD-004",
      name: "Drinking water",
      category: "Drinks",
      price: 20,
      cost: 12,
      stock: 0,
      reorder: 10,
      allergens: "",
      active: true,
      image: 3,
    },
  ],
});
const store = createBrowserStore<CanteenState>({ key: "rooh-canteen-store-v1", seed });
// Canteen sales touch wallets and stock together, so a sale the browser cannot store must not count.
const save = (next: CanteenState) => store.setOrThrow(() => next);
export const useCanteen = store.use;
export const getCanteen = store.get;
const fail = (error: string): Result => ({ ok: false, error });
// Settlements in flight, so a double click cannot send the same shift twice.
const settling = new Set<string>();
const round = (n: number) => Math.round(n * 100) / 100;
const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 10_000_000;
const stamp = () => new Date().toISOString();
const next = (s: CanteenState, prefix: string) => `${prefix}-${String(s.seq + 1).padStart(6, "0")}`;
function access(byId: string, permission: Permission): string | null {
  const e = getEmployee(byId);
  return e && can(e, "module.canteen") && can(e, permission)
    ? closedDate(today())
      ? "This accounting period is closed"
      : null
    : "You do not have permission for this canteen action";
}
export function personOf(id: string) {
  const student = getStudents().students.find(
    (s) => s.id.toLowerCase() === id.trim().toLowerCase() && s.status === "Active",
  );
  if (student)
    return { id: student.id, name: fullName(student), kind: "Student", studentId: student.id };
  const employee = getHR().employees.find(
    (e) => e.id.toLowerCase() === id.trim().toLowerCase() && e.loginActive !== false,
  );
  return employee ? { id: employee.id, name: employee.name, kind: "Staff" } : null;
}
export const walletBalance = (id: string, s: Pick<CanteenState, "entries"> = store.get()) =>
  round(s.entries.filter((e) => e.personId === id).reduce((n, e) => n + e.amount, 0));
export const openShift = (byId: string, s = store.get()) =>
  s.shifts.find((x) => x.byId === byId && !x.closedAt);
export function shiftTotals(shift: Shift, s = store.get()) {
  const cashSales = s.sales
    .filter((x) => x.shiftId === shift.id && x.mode === "Cash")
    .reduce((n, x) => n + x.total, 0);
  const recharges = s.entries
    .filter((x) => x.shiftId === shift.id && x.kind === "Recharge")
    .reduce((n, x) => n + x.amount, 0);
  const refunds = s.refunds
    .filter((r) => r.shiftId === shift.id && r.status === "Approved")
    .reduce(
      (n, r) => n + (s.sales.find((x) => x.id === r.saleId && x.mode === "Cash")?.total ?? 0),
      0,
    );
  return {
    cashSales,
    recharges,
    refunds,
    expected: round(shift.opening + cashSales + recharges - refunds),
    net: round(cashSales + recharges - refunds),
  };
}
/**
 * @deprecated Browser-only writes. No screen calls them: the canteen screens use canteen.functions.ts.
 * Kept only for the browser-store tests until those are retired.
 */
export const canteen = {
  open(byId: string, opening: number): Result {
    const err = access(byId, "canteen.sell");
    if (err) return fail(err);
    const s = store.get();
    if (!valid(opening)) return fail("Enter a valid opening cash amount");
    if (openShift(byId, s)) return fail("You already have an open shift");
    const id = next(s, "SHIFT");
    save({
      ...s,
      seq: s.seq + 1,
      shifts: [{ id, byId, opening: round(opening), openedAt: stamp() }, ...s.shifts],
    });
    return { ok: true, id };
  },
  recharge(personId: string, amount: number, reference: string, byId: string): Result {
    const err = access(byId, "canteen.wallet");
    if (err) return fail(err);
    const p = personOf(personId),
      s = store.get(),
      shift = openShift(byId, s);
    if (!p) return fail("Student / Employee ID was not found");
    if (!shift) return fail("Open your cash shift first");
    if (!valid(amount) || amount <= 0 || !reference.trim())
      return fail("Positive amount and receipt reference are required");
    if (
      s.entries.some(
        (e) => e.kind === "Recharge" && e.ref.toLowerCase() === reference.trim().toLowerCase(),
      )
    )
      return fail("This recharge reference is already recorded");
    const id = next(s, "TOPUP");
    save({
      ...s,
      seq: s.seq + 1,
      entries: [
        {
          id,
          personId: p.id,
          ...(p.kind === "Student" ? { studentId: p.id } : {}),
          amount: round(amount),
          date: stamp(),
          kind: "Recharge",
          ref: reference.trim(),
          byId,
          shiftId: shift.id,
        },
        ...s.entries,
      ],
    });
    return { ok: true, id };
  },
  control(
    personId: string,
    frozen: boolean,
    dailyLimit: number,
    blockedItems: string[],
    byId: string,
  ): Result {
    const err = access(byId, "canteen.wallet");
    if (err) return fail(err);
    const p = personOf(personId),
      s = store.get();
    if (!p || !valid(dailyLimit) || blockedItems.some((id) => !s.items.some((i) => i.id === id)))
      return fail("Enter a valid person, limit and menu items");
    const w: Wallet = {
      personId: p.id,
      ...(p.kind === "Student" ? { studentId: p.id } : {}),
      frozen,
      dailyLimit: round(dailyLimit),
      blockedItems: [...new Set(blockedItems)],
    };
    save({ ...s, wallets: [...s.wallets.filter((x) => x.personId !== p.id), w] });
    return { ok: true };
  },
  checkout(
    cart: { itemId: string; qty: number }[],
    mode: Sale["mode"],
    personId: string,
    tendered: number,
    byId: string,
  ): Result {
    const err = access(byId, "canteen.sell");
    if (err) return fail(err);
    const s = store.get(),
      shift = openShift(byId, s);
    if (!shift) return fail("Open your cash shift first");
    if (
      !cart.length ||
      !["Cash", "Wallet"].includes(mode) ||
      new Set(cart.map((x) => x.itemId)).size !== cart.length
    )
      return fail("Choose valid, unique menu items");
    const p = personId.trim() ? personOf(personId) : null;
    if ((mode === "Wallet" || personId.trim()) && !p)
      return fail("Student / Employee ID was not found");
    const lines: SaleLine[] = [];
    for (const c of cart) {
      const i = s.items.find((i) => i.id === c.itemId);
      if (!i?.active || !Number.isInteger(c.qty) || c.qty <= 0 || c.qty > i.stock)
        return fail("An item is unavailable or has insufficient stock");
      lines.push({ itemId: i.id, name: i.name, qty: c.qty, price: i.price, cost: i.cost });
    }
    const total = round(lines.reduce((n, l) => n + l.qty * l.price, 0));
    if (!valid(total) || total <= 0) return fail("Invalid sale total");
    const wallet = p ? s.wallets.find((w) => w.personId === p.id) : undefined;
    if (wallet?.blockedItems.some((id) => lines.some((l) => l.itemId === id)))
      return fail("This customer has a blocked food item");
    if (mode === "Wallet" && p) {
      if (wallet?.frozen) return fail("This wallet is frozen");
      if (walletBalance(p.id, s) < total)
        return fail("Insufficient wallet balance — recharge or use cash");
      const spent = s.sales
        .filter((x) => x.personId === p.id && !x.refunded && dateOf(x.date) === today())
        .reduce((n, x) => n + x.total, 0);
      if (wallet?.dailyLimit && spent + total > wallet.dailyLimit)
        return fail("This purchase exceeds the customer's daily spending limit");
    }
    if (mode === "Cash" && (!valid(tendered) || tendered < total))
      return fail("Cash received must cover the total");
    const id = next(s, "POS"),
      date = stamp();
    const sale: Sale = {
      id,
      date,
      personId: p?.id ?? "",
      ...(p?.kind === "Student" ? { studentId: p.id } : {}),
      mode,
      lines,
      total,
      tendered: mode === "Cash" ? round(tendered) : total,
      change: mode === "Cash" ? round(tendered - total) : 0,
      shiftId: shift.id,
      byId,
      refunded: false,
    };
    save({
      ...s,
      seq: s.seq + 1,
      sales: [sale, ...s.sales],
      items: s.items.map((i) => ({
        ...i,
        stock: i.stock - (lines.find((l) => l.itemId === i.id)?.qty ?? 0),
      })),
      moves: [
        ...lines.map((l) => ({
          id: `${id}-${l.itemId}`,
          itemId: l.itemId,
          qty: -l.qty,
          date,
          kind: "Sale" as const,
          ref: id,
          byId,
        })),
        ...s.moves,
      ],
      entries:
        mode === "Wallet" && p
          ? [
              {
                id,
                personId: p.id,
                ...(p.kind === "Student" ? { studentId: p.id } : {}),
                date,
                amount: -total,
                kind: "Purchase",
                ref: id,
                byId,
                shiftId: shift.id,
              },
              ...s.entries,
            ]
          : s.entries,
    });
    return { ok: true, id };
  },
  saveItem(input: Omit<MenuItem, "stock" | "id">, byId: string, editId?: string): Result {
    const err = access(byId, "canteen.stock");
    if (err) return fail(err);
    const s = store.get();
    if (
      !input.name.trim() ||
      !input.category.trim() ||
      !valid(input.price) ||
      input.price <= 0 ||
      !valid(input.cost) ||
      !Number.isInteger(input.reorder) ||
      input.reorder < 0
    )
      return fail("Name, category, positive price and valid cost / reorder are required");
    if (
      s.items.some(
        (i) => i.id !== editId && i.name.toLowerCase() === input.name.trim().toLowerCase(),
      )
    )
      return fail("This menu item already exists");
    const old = s.items.find((i) => i.id === editId);
    if (editId && !old) return fail("Menu item not found");
    const id = old?.id ?? next(s, "FOOD"),
      item = {
        ...input,
        name: input.name.trim(),
        category: input.category.trim(),
        id,
        stock: old?.stock ?? 0,
      };
    save({
      ...s,
      seq: s.seq + (old ? 0 : 1),
      items: old ? s.items.map((i) => (i.id === id ? item : i)) : [...s.items, item],
    });
    return { ok: true, id };
  },
  move(
    itemId: string,
    kind: "Receive" | "Waste" | "Count",
    qty: number,
    ref: string,
    byId: string,
  ): Result {
    const err = access(byId, "canteen.stock");
    if (err) return fail(err);
    const s = store.get(),
      item = s.items.find((i) => i.id === itemId);
    if (
      !item ||
      !Number.isInteger(qty) ||
      qty < 0 ||
      qty > 1_000_000 ||
      (kind !== "Count" && qty === 0) ||
      !ref.trim()
    )
      return fail("Select an item, valid whole quantity and store reference / reason");
    const delta = kind === "Receive" ? qty : kind === "Waste" ? -qty : qty - item.stock;
    if (item.stock + delta < 0) return fail("Stock cannot become negative");
    const id = next(s, "STOCK");
    save({
      ...s,
      seq: s.seq + 1,
      items: s.items.map((i) => (i.id === itemId ? { ...i, stock: i.stock + delta } : i)),
      moves: [{ id, itemId, date: stamp(), qty: delta, kind, ref: ref.trim(), byId }, ...s.moves],
    });
    return { ok: true, id };
  },
  requestRefund(saleId: string, reason: string, restock: boolean, byId: string): Result {
    const err = access(byId, "canteen.sell");
    if (err) return fail(err);
    const s = store.get(),
      sale = s.sales.find((x) => x.id === saleId);
    if (
      !sale ||
      sale.refunded ||
      s.refunds.some((x) => x.saleId === saleId && x.status !== "Rejected")
    )
      return fail("Sale already refunded or a request is pending");
    if (closedDate(dateOf(sale.date))) return fail("The sale's accounting period is closed");
    if (!reason.trim()) return fail("Refund reason is required");
    const id = next(s, "REFUND");
    save({
      ...s,
      seq: s.seq + 1,
      refunds: [
        { id, saleId, reason: reason.trim(), restock, byId, status: "Pending" },
        ...s.refunds,
      ],
    });
    return { ok: true, id };
  },
  decideRefund(id: string, approved: boolean, byId: string): Result {
    const err = access(byId, "canteen.refund");
    if (err) return fail(err);
    const s = store.get(),
      r = s.refunds.find((x) => x.id === id),
      sale = s.sales.find((x) => x.id === r?.saleId),
      shift = openShift(byId, s),
      employee = getEmployee(byId);
    if (!r || r.status !== "Pending" || !sale || sale.refunded || !employee)
      return fail("Refund is no longer pending");
    if (r.byId === byId || sale.byId === byId)
      return fail("Another authorised employee must decide this refund");
    if (closedDate(dateOf(sale.date))) return fail("The sale's accounting period is closed");
    if (approved) {
      const limit = approvalCheck(employee, sale.total);
      if (limit) return fail(limit);
      if (!shift) return fail("Open your shift to process a refund");
      if (sale.mode === "Cash" && shiftTotals(shift, s).expected < sale.total)
        return fail("Not enough cash in the refund shift");
    }
    const date = stamp();
    save({
      ...s,
      refunds: s.refunds.map((x) =>
        x.id === id
          ? {
              ...x,
              status: approved ? "Approved" : "Rejected",
              decidedBy: byId,
              date,
              shiftId: shift?.id,
            }
          : x,
      ),
      sales: approved
        ? s.sales.map((x) => (x.id === sale.id ? { ...x, refunded: true } : x))
        : s.sales,
      items:
        approved && r.restock
          ? s.items.map((i) => ({
              ...i,
              stock: i.stock + (sale.lines.find((l) => l.itemId === i.id)?.qty ?? 0),
            }))
          : s.items,
      moves:
        approved && r.restock
          ? [
              ...sale.lines.map((l) => ({
                id: `${id}-${l.itemId}`,
                itemId: l.itemId,
                qty: l.qty,
                date,
                kind: "Refund" as const,
                ref: id,
                byId,
              })),
              ...s.moves,
            ]
          : s.moves,
      entries:
        approved && sale.mode === "Wallet"
          ? [
              {
                id,
                personId: sale.personId,
                ...(sale.studentId ? { studentId: sale.studentId } : {}),
                amount: sale.total,
                kind: "Refund",
                date,
                ref: sale.id,
                byId,
                shiftId: shift?.id ?? "",
              },
              ...s.entries,
            ]
          : s.entries,
    });
    return { ok: true };
  },
  close(byId: string, counted: number, note: string): Result {
    const err = access(byId, "canteen.sell");
    if (err) return fail(err);
    const s = store.get(),
      shift = openShift(byId, s);
    if (!shift || !valid(counted)) return fail("Open shift and valid counted cash are required");
    const totals = shiftTotals(shift, s),
      difference = round(counted - totals.expected);
    if (difference !== 0 && !note.trim()) return fail("Explain the cash difference before closing");
    save({
      ...s,
      shifts: s.shifts.map((x) =>
        x.id === shift.id
          ? {
              ...x,
              closedAt: stamp(),
              counted: round(counted),
              expected: totals.expected,
              difference,
              note: note.trim(),
            }
          : x,
      ),
    });
    return { ok: true };
  },
  async submitSettlement(shiftId: string, byId: string): Promise<Result> {
    const err = access(byId, "canteen.reports");
    if (err) return fail(err);
    const e = getEmployee(byId),
      s = store.get(),
      shift = s.shifts.find((x) => x.id === shiftId);
    if (!e || !can(e, "finance.entry")) return fail("Finance entry permission is required");
    if (!shift?.closedAt || shift.financeRef)
      return fail("Close the shift first; each settlement can be submitted once");
    const totals = shiftTotals(shift, s);
    if (totals.net <= 0)
      return fail("No positive net cash to submit; reconcile refunds with Accounts");
    if (shift.difference !== 0) return fail("Reconcile the cash difference before settlement");
    if (settling.has(shiftId)) return fail("This settlement is already being sent");
    settling.add(shiftId);
    let r: Awaited<ReturnType<typeof submitServerIncome>>;
    try {
      // The key is fixed per shift, so a retry after a lost reply cannot send the settlement twice.
      r = await submitServerIncome(
        {
          kind: "General",
          date: today(),
          head: "Canteen cash clearing",
          studentId: "",
          qty: 1,
          amount: totals.net,
          account: "Cash",
          campus: "",
          note: `${shift.id}: cash sales ${totals.cashSales}; prepaid wallet deposits ${totals.recharges}; refunds ${totals.refunds}. Wallet deposits are liabilities, not food revenue. Opening float excluded.`,
          receivedBy: e.name,
        },
        `settlement:${shiftId}`,
      );
    } finally {
      settling.delete(shiftId);
    }
    if (!r.ok) return fail(r.error);
    save({
      ...s,
      shifts: s.shifts.map((x) => (x.id === shiftId ? { ...x, financeRef: shiftId } : x)),
    });
    return { ok: true };
  },
};
export const __resetCanteen = store.reset;
