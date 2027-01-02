// Store & operations rules: record shapes, pure maths and step-order checks, shared by the server
// (ops.server.ts, ops-procurement.server.ts), the screens and the tests. No database or browser
// imports here. Each formula is tested with concrete numbers in ops-rules.test.ts.

export const round2 = (n: number) => Math.round(n * 100) / 100;

export interface DealLineInput {
  productId: string;
  qty: number;
  price: number;
  discount: number;
}

/** qty × price − line discount, never below zero. */
export const lineTotal = (l: Pick<DealLineInput, "qty" | "price" | "discount">) =>
  Math.max(0, l.qty * l.price - l.discount);

/** Bill total: lines minus the bill-level discount (৳ amount, or % capped at 100), rounded, ≥ 0. */
export function dealTotal(d: {
  lines: Pick<DealLineInput, "qty" | "price" | "discount">[];
  extraDiscount: number;
  discType: "৳" | "%";
}): number {
  const sub = d.lines.reduce((a, l) => a + lineTotal(l), 0);
  const off = d.discType === "%" ? (sub * Math.min(100, d.extraDiscount)) / 100 : d.extraDiscount;
  return Math.max(0, Math.round(sub - off));
}

/** Purchase order total: subtotal plus VAT and tax (each a percentage), rounded. */
export function poTotal(p: {
  lines: { amount: number }[];
  vatPct: number;
  taxPct: number;
}): number {
  const sub = p.lines.reduce((a, l) => a + l.amount, 0);
  return Math.round(sub * (1 + (p.vatPct + p.taxPct) / 100));
}

/** Fund requisition or supplier payment total: sum of its line amounts. */
export const frTotal = (f: { lines: { amount: number }[] }) =>
  round2(f.lines.reduce((a, l) => a + l.amount, 0));

export const isMobile = (m: string) => /^01\d{9}$/.test(m);

/** Maker ≠ checker. A person can never approve what they entered. */
export function makerCheckerProblem(makerId: string, checkerId: string): string | null {
  return makerId === checkerId ? "You entered this — another person must approve it" : null;
}

/** Sale or purchase bill input. Returns the first problem, or null. */
export function dealInputProblem(input: {
  kind: "Sale" | "Purchase";
  partyFound: boolean;
  lines: DealLineInput[];
  extraDiscount: number;
  discType: "৳" | "%";
  paid: number;
}): string | null {
  if (!input.partyFound) return "Choose a customer or vendor";
  if (!input.lines.length) return "Add at least one item";
  for (const l of input.lines) {
    if (!Number.isInteger(l.qty) || l.qty <= 0) return "Quantity must be a whole number above 0";
    if (!(l.price >= 0) || !Number.isFinite(l.price)) return "Price cannot be negative";
    if (!(l.discount >= 0) || !Number.isFinite(l.discount)) return "Discount cannot be negative";
  }
  if (!(input.extraDiscount >= 0)) return "Discount cannot be negative";
  if (input.discType === "%" && input.extraDiscount > 100) return "Discount % cannot exceed 100";
  const total = dealTotal({
    lines: input.lines,
    extraDiscount: input.extraDiscount,
    discType: input.discType,
  });
  if (!(input.paid >= 0) || input.paid > total)
    return "Paid amount must be between 0 and the total";
  return null;
}

/** Stock check: every line's qty must fit the stock on hand (summed per product). */
export function stockProblem(
  lines: { productId: string; qty: number }[],
  onHand: Map<string, { name: string; qty: number }>,
): string | null {
  const need = new Map<string, number>();
  for (const l of lines) need.set(l.productId, (need.get(l.productId) ?? 0) + l.qty);
  for (const [productId, qty] of need) {
    const p = onHand.get(productId);
    if (!p) return `Unknown item ${productId}`;
    if (qty > p.qty) return `Not enough stock for ${p.name}: ${p.qty} in stock, ${qty} needed`;
  }
  return null;
}

/** Requisition status must be Approved before a CS can be raised against it. */
export function csStepProblem(reqStatus: string | undefined): string | null {
  if (!reqStatus) return "Requisition not found";
  if (reqStatus !== "Approved")
    return "Requisition must be approved before a comparative statement";
  return null;
}

/** Each CS item needs ≥ 3 quotes from different suppliers with price > 0, and a chosen supplier. */
export function csItemsProblem(
  items: {
    item: string;
    quotes: { supplierId: string; price: number }[];
    chosenSupplierId: string;
  }[],
): string | null {
  if (!items.length) return "Add at least one item";
  for (const it of items) {
    const priced = it.quotes.filter((q) => q.supplierId && q.price > 0);
    const distinct = new Set(priced.map((q) => q.supplierId)).size;
    if (distinct < 3) return `${it.item} needs at least 3 supplier quotes`;
    if (distinct !== priced.length) return `${it.item}: quote each supplier once`;
    if (!priced.some((q) => q.supplierId === it.chosenSupplierId))
      return `Choose a supplier for ${it.item}`;
  }
  return null;
}

/**
 * A purchase order needs an Approved CS and a supplier chosen for at least one of its items. A CS
 * may choose different suppliers per item: each of them gets one order of their own.
 */
export function poStepProblem(input: {
  csStatus: string | undefined;
  supplierId: string;
  chosenSupplierIds: string[];
  orderedSupplierIds: string[];
}): string | null {
  if (input.csStatus !== "Approved") return "The comparative statement must be approved first";
  if (!input.chosenSupplierIds.includes(input.supplierId))
    return "Order must go to a supplier chosen in the CS";
  if (input.orderedSupplierIds.includes(input.supplierId))
    return "An order was already issued to this supplier";
  return null;
}

/** The suppliers chosen in a CS that still have no order. */
export function unorderedSuppliers(
  items: { chosen: string }[],
  orderedSupplierIds: string[],
): string[] {
  return [...new Set(items.map((i) => i.chosen))].filter((id) => !orderedSupplierIds.includes(id));
}

/** The lines of one supplier's order: the items chosen for them, at their quoted unit price. */
export function poLinesFromCs(items: CsItem[], supplierId: string): PoLine[] {
  return items
    .filter((it) => it.chosen === supplierId)
    .map((it) => {
      const quote = it.quotes.find((q) => q.supplierId === supplierId);
      return {
        item: it.item,
        description: it.description,
        brand: quote?.brand ?? "",
        qty: it.qty,
        amount: round2((quote?.price ?? 0) * it.qty),
      };
    });
}

/** Best quote for a CS item = lowest price. */
export const bestQuote = (it: Pick<CsItem, "quotes">) =>
  [...it.quotes].filter((q) => q.supplierId && q.price > 0).sort((a, b) => a.price - b.price)[0];

/** Procurement approvals (requisition, CS, fund requisition) belong to the Chairman. */
export function chairmanProblem(role: string): string | null {
  return role === "super_admin" ? null : "Only the Chairman (Super Admin) can decide this";
}

/** An FR (fund requisition) needs a PO. Total of all non-rejected FRs must not exceed the PO total. */
export function frProblem(input: {
  poFound: boolean;
  alreadyRequested: number;
  total: number;
  poTotal: number;
}): string | null {
  if (!input.poFound) return "Create a purchase order before a fund requisition";
  if (!(input.total > 0)) return "Enter at least one amount";
  if (round2(input.alreadyRequested + input.total) > round2(input.poTotal))
    return "Total FRs cannot exceed the PO total";
  return null;
}

/** A supplier payment (SP) needs an Approved FR, goods received (PO not Open), and room under the FR. */
export function spProblem(input: {
  frKind: string | undefined;
  frStatus: string | undefined;
  poStatus: string | undefined;
  spentOnFr: number;
  total: number;
  frTotal: number;
}): string | null {
  if (input.frKind !== "FR" || input.frStatus !== "Approved")
    return "Choose an approved fund requisition";
  if (input.poStatus === "Open") return "Goods must be received before paying the supplier";
  if (round2(input.spentOnFr + input.total) > round2(input.frTotal))
    return "This payment would exceed the approved FR amount";
  return null;
}

// ---------- Procurement records ----------

export type Approval = "Pending" | "Approved" | "Rejected";
export const UNITS = ["Piece", "Kilogram", "Box", "Ream", "Set", "Litre"] as const;
export const REQ_STATUS = [
  "Pending",
  "Approved",
  "Rejected",
  "CS Done",
  "Ordered",
  "Closed",
] as const;

export interface ReqLine {
  item: string;
  description: string;
  qty: number;
  unit: string;
}
export interface Requisition {
  id: string;
  type: "Academic" | "Admin";
  requester: string;
  designation: string;
  campus: string;
  location: string;
  priority: "Urgent" | "Regular";
  expected: string;
  lines: ReqLine[];
  /** Name of the attached paper; the file itself is not stored. */
  docName: string;
  status: (typeof REQ_STATUS)[number];
  createdOn: string;
  byId: string;
  checkedBy: string;
}
export interface Quote {
  supplierId: string;
  brand: string;
  price: number;
  delivery: string;
}
export interface CsItem extends ReqLine {
  quotes: Quote[];
  chosen: string;
}
export interface CS {
  id: string;
  reqId: string;
  date: string;
  items: CsItem[];
  status: Approval;
  byId: string;
  checkedBy: string;
}
export interface PoLine {
  item: string;
  description: string;
  brand: string;
  qty: number;
  amount: number;
}
export interface PO {
  id: string;
  type: "Purchase Order" | "Work Order";
  date: string;
  csId: string;
  reqId: string;
  supplierId: string;
  location: string;
  contact: string;
  poc: string;
  start: string;
  end: string;
  lines: PoLine[];
  vatPct: number;
  taxPct: number;
  terms: string;
  status: "Open" | "Received" | "Closed";
  byId: string;
}
export interface FrLine {
  item: string;
  campus: string;
  supplierId: string;
  mop: "CHEQUE" | "CASH";
  amount: number;
  remark: string;
}
/** FR = fund requisition (ask Accounts for money); SP = supplier payment against an approved FR. */
export interface FR {
  id: string;
  kind: "FR" | "SP";
  reqId: string;
  poId: string;
  frId: string;
  date: string;
  expected: string;
  lines: FrLine[];
  status: Approval;
  byId: string;
  checkedBy: string;
}
export interface ProcurementData {
  requisitions: Requisition[];
  cs: CS[];
  pos: PO[];
  frs: FR[];
}

/** Paid so far by SPs against one approved FR. */
export const spentOnFr = (frId: string, frs: FR[]) =>
  round2(
    frs
      .filter((x) => x.kind === "SP" && x.frId === frId && x.status !== "Rejected")
      .reduce((a, x) => a + frTotal(x), 0),
  );

// ---------- Records the school server holds (parties, suppliers, products, bills) ----------

export type PartyKind = "Customer" | "Vendor";
export type Account = "Cash" | "Bank" | "Other";

export interface Party {
  id: string;
  name: string;
  address: string;
  deliveryAddress: string;
  mobile: string;
  whatsapp: string;
  district: string;
  email: string;
  policeStation: string;
  notes: string;
}
export type PartyFields = Omit<Party, "id">;

export interface Supplier {
  id: string;
  category: string;
  name: string;
  phone: string;
  email: string;
  location: string;
  poc: string;
  pocPhone: string;
}
export type SupplierFields = Omit<Supplier, "id">;

export interface Product {
  id: string;
  name: string;
  description: string;
  qty: number;
  buy: number;
  sell: number;
  reorder: number;
}
/** What a person may type. Stock and buying price change only through bills. */
export type ProductFields = Pick<Product, "name" | "description" | "sell" | "reorder">;

export interface Line {
  productId: string;
  description: string;
  qty: number;
  price: number;
  discount: number;
}
export interface Deal {
  id: string;
  kind: "Sale" | "Purchase";
  partyId: string;
  date: string;
  lines: Line[];
  extraDiscount: number;
  discType: "৳" | "%";
  account: Account;
  byId: string;
  payments: { date: string; amount: number }[];
}
export interface OpsAuditRow {
  at: string;
  byId: string;
  action: string;
  ref: string;
}
export interface OpsData {
  customers: Party[];
  vendors: Party[];
  suppliers: Supplier[];
  products: Product[];
  deals: Deal[];
  audit: OpsAuditRow[];
}
/** A vendor or supplier as the Finance bill form needs it: a name and a phone number. */
export interface Payee {
  id: string;
  name: string;
  phone: string;
}

export const dealPaid = (d: Pick<Deal, "payments">) =>
  round2(d.payments.reduce((a, p) => a + p.amount, 0));
export const dealDue = (d: Pick<Deal, "lines" | "extraDiscount" | "discType" | "payments">) =>
  round2(dealTotal(d) - dealPaid(d));

/** Name and an 11-digit mobile for everyone; a vendor also needs an address and an email. */
export function partyProblem(kind: PartyKind, p: PartyFields): string | null {
  if (!p.name.trim() || !isMobile(p.mobile))
    return "Name and an 11-digit mobile number (01XXXXXXXXX) are required";
  if (kind === "Vendor" && (!p.address.trim() || !/^\S+@\S+\.\S+$/.test(p.email.trim())))
    return "Vendor address and a valid email are required";
  return null;
}

export function supplierProblem(p: SupplierFields): string | null {
  if (!p.name.trim() || !isMobile(p.phone))
    return "Supplier name and an 11-digit phone are required";
  if (p.pocPhone && !isMobile(p.pocPhone)) return "POC phone must be 11 digits";
  return null;
}

export function productProblem(p: ProductFields): string | null {
  if (!p.name.trim()) return "Product name is required";
  if (!(p.sell >= 0) || !(p.reorder >= 0)) return "Price and re-order level cannot be negative";
  if (!Number.isInteger(p.reorder)) return "Re-order level must be a whole number";
  return null;
}

/** The sentence the Audit Trail shows for one server audit row. */
export function opsAuditText(action: string, details: Record<string, unknown>): string {
  const money = (v: unknown) => (typeof v === "number" ? ` · ৳${v}` : "");
  if (action === "ops.sale_saved") return `Sale saved${money(details["total"])}`;
  if (action === "ops.purchase_saved") return `Purchase saved${money(details["total"])}`;
  if (action === "ops.deal_paid")
    return `${details["kind"] === "Sale" ? "Payment received" : "Bill paid"}${money(details["amount"])}`;
  const words = action
    .replace(/^ops\./, "")
    .replace(/_/g, " ")
    .replace(/^(cs|po|fr|sp)\b/, (w) => w.toUpperCase());
  const text = words.charAt(0).toUpperCase() + words.slice(1);
  const who = details["name"] ?? details["personId"];
  return `${text}${typeof who === "string" ? ` · ${who}` : ""}${money(details["total"])}`;
}
