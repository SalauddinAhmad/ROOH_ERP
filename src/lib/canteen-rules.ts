// Pure canteen rules (Batch 2). No database here, so every rule can be tested with concrete numbers.
// canteen.server.ts applies these inside a transaction after it has locked the rows they read.

export const TOPUP_MAX = 10_000_000;
export const CART_QTY_MAX = 1000;
export const CART_LINES_MAX = 50;

/** Round a taka amount to paisa, so sums never carry floating-point noise into the database. */
export const money = (n: number): number => Math.round(n * 100) / 100;

export function cartProblem(cart: { itemId: string; qty: number }[]): string | null {
  if (cart.length === 0) return "Choose at least one menu item";
  if (cart.length > CART_LINES_MAX) return "Too many menu items in one sale";
  if (new Set(cart.map((c) => c.itemId)).size !== cart.length) return "Choose each menu item once";
  if (cart.some((c) => !Number.isInteger(c.qty) || c.qty <= 0 || c.qty > CART_QTY_MAX))
    return `Quantity must be a whole number from 1 to ${CART_QTY_MAX}`;
  return null;
}

export function topUpProblem(amount: number, reference: string): string | null {
  if (!Number.isFinite(amount) || amount <= 0 || amount > TOPUP_MAX)
    return "Enter a positive amount up to ৳10,000,000";
  if (!reference.trim()) return "A receipt reference is required";
  return null;
}

/** Frozen wallets and wallets short of the total are refused before any money moves. */
export function walletProblem(balance: number, total: number, frozen: boolean): string | null {
  if (frozen) return "This wallet is frozen";
  if (balance < total) return "Insufficient wallet balance — recharge or use cash";
  return null;
}

/** A daily limit of 0 means no limit. Only sales that were not refunded count towards the day. */
export function dailyLimitProblem(spentToday: number, total: number, limit: number): string | null {
  if (limit > 0 && money(spentToday + total) > limit)
    return "This purchase exceeds the customer's daily spending limit";
  return null;
}

export function blockedItemProblem(blocked: string[], cartItemIds: string[]): string | null {
  return cartItemIds.some((id) => blocked.includes(id))
    ? "This customer has a blocked food item"
    : null;
}

export type StockKind = "Receive" | "Waste" | "Count";

/** Returns the change in stock for a receipt, waste or count, or a reason it is refused. */
export function stockDelta(
  stock: number,
  kind: StockKind,
  qty: number,
): { delta: number } | { problem: string } {
  if (!Number.isInteger(qty) || qty < 0 || qty > 1_000_000)
    return { problem: "Enter a valid whole quantity" };
  if (kind !== "Count" && qty === 0) return { problem: "Enter a quantity above zero" };
  const delta = kind === "Receive" ? qty : kind === "Waste" ? -qty : qty - stock;
  if (stock + delta < 0) return { problem: "Stock cannot become negative" };
  return { delta };
}

/** Maker ≠ checker: the person who requested a refund, or who made the sale, cannot decide it. */
export function refundDecisionProblem(
  requestedBy: string,
  saleBy: string,
  deciderId: string,
): string | null {
  return deciderId === requestedBy || deciderId === saleBy
    ? "Another authorised employee must decide this refund"
    : null;
}

/** A valid amount of cash to start or count a drawer. */
export function cashAmountProblem(amount: number, message: string): string | null {
  return Number.isFinite(amount) && amount >= 0 && amount <= TOPUP_MAX ? null : message;
}

export interface DrawerMoney {
  opening: number;
  cashSales: number;
  recharges: number;
  refunds: number;
}

/** What should be in the drawer, and what of it is the shift's own takings. */
export function drawerTotals(m: DrawerMoney) {
  const net = money(m.cashSales + m.recharges - m.refunds);
  return { ...m, net, expected: money(m.opening + net) };
}

/** Why a closed shift's cash cannot be handed to Accounts (null when it can). */
export function settlementProblem(shift: {
  closed: boolean;
  status: string;
  difference: number;
  net: number;
}): string | null {
  if (!shift.closed || shift.status === "Pending" || shift.status === "Approved")
    return "Close the shift first; each settlement can be submitted once";
  if (shift.net <= 0) return "No positive net cash to submit; reconcile refunds with Accounts";
  if (shift.difference !== 0) return "Reconcile the cash difference before settlement";
  return null;
}

export interface MenuItemInput {
  name: string;
  category: string;
  price: number;
  cost: number;
  reorder: number;
  allergens: string;
  active: boolean;
}

/** Why a menu item cannot be saved (null when it can). Same rules as the browser menu form. */
export function menuItemProblem(input: MenuItemInput): string | null {
  const amount = (n: number) => Number.isFinite(n) && n >= 0 && n <= TOPUP_MAX;
  if (
    !input.name.trim() ||
    !input.category.trim() ||
    !amount(input.price) ||
    money(input.price) <= 0 ||
    !amount(input.cost) ||
    !Number.isInteger(input.reorder) ||
    input.reorder < 0
  )
    return "Name, category, positive price and valid cost / reorder are required";
  return null;
}
