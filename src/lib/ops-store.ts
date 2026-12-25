// Store & Operations from the old ERP: store (customers, vendors, products, sales, purchases),
// procurement (requisition → CS → PO → FR → SP, with audit trail) and transport routes.
// Demo store in localStorage. Stock, approval-order and payment-limit rules here must be
// enforced the same way by the school's server. Money paid/received is sent to Finance as a
// pending entry so it still needs maker–checker approval there.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { createIdMaker, repairIds } from "./record-ids";
import { entryDateError, finance, postingError, type Account } from "./finance-store";
import { deletionCheck } from "./hr-store";
import { daysAgo, today } from "./dates";

export type Approval = "Pending" | "Approved" | "Rejected";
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
export interface Product {
  id: string;
  name: string;
  description: string;
  qty: number;
  buy: number;
  sell: number;
  reorder: number;
}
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
  paid: number;
  account: Account;
  byId: string;
  payments: { date: string; amount: number }[];
}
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
  file?: { name: string; size: number; type: string } | undefined;
  status: (typeof REQ_STATUS)[number];
  createdOn: string;
  byId: string;
  checkedBy: string;
}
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
export interface Audit {
  at: string;
  byId: string;
  action: string;
  ref: string;
}
export interface Route {
  id: string;
  name: string;
  description: string;
  start: string;
  end: string;
  pickup: string;
  drop: string;
  supervisorId: string;
  checkpoints: string[];
  capacity: number;
}
export interface RouteMember {
  routeId: string;
  kind: "Employee" | "Student";
  personId: string;
  checkpoint: string;
  since: string;
}

interface State extends WithArchive {
  customers: Party[];
  vendors: Party[];
  products: Product[];
  deals: Deal[];
  requisitions: Requisition[];
  suppliers: Supplier[];
  cs: CS[];
  pos: PO[];
  frs: FR[];
  audit: Audit[];
  routes: Route[];
  members: RouteMember[];
  seq: number;
}

const party = (id: string, name: string, mobile: string, address = "Dhaka"): Party => ({
  id,
  name,
  address,
  deliveryAddress: "",
  mobile,
  whatsapp: "",
  district: "Dhaka",
  email: "",
  policeStation: "",
  notes: "",
});

function seed(): State {
  const p = (
    id: string,
    name: string,
    qty: number,
    buy: number,
    sell: number,
    reorder = 10,
  ): Product => ({ id, name, description: "", qty, buy, sell, reorder });
  return {
    seq: 100,
    customers: [party("CU-0001", "Walk-in customer", "01700000001")],
    vendors: [party("VN-0001", "Dhaka Stationers", "01700000010")],
    products: [
      p("PR-0001", "A4 Paper (Ream)", 40, 420, 480),
      p("PR-0002", "Pencil 2B", 300, 8, 12, 50),
      p("PR-0003", "Eraser", 8, 5, 10, 30),
      p("PR-0004", "School Diary", 120, 90, 150),
    ],
    deals: [],
    requisitions: [
      {
        id: "MR-0001",
        type: "Academic",
        requester: "Farzana Akter",
        designation: "Lead Teacher",
        campus: "Main Campus",
        location: "Grade 1 classroom",
        priority: "Regular",
        expected: daysAgo(-10),
        lines: [
          { item: "Whiteboard marker", description: "Black, refillable", qty: 24, unit: "Piece" },
        ],
        status: "Pending",
        createdOn: daysAgo(1),
        byId: "EMP-001",
        checkedBy: "",
      },
    ],
    suppliers: [
      {
        id: "SU-0001",
        category: "Stationery",
        name: "Green Printers",
        phone: "01711111111",
        email: "",
        location: "Nilkhet",
        poc: "Rahim",
        pocPhone: "01711111112",
      },
      {
        id: "SU-0002",
        category: "Stationery",
        name: "ABC Tech",
        phone: "01722222222",
        email: "",
        location: "Elephant Road",
        poc: "Karim",
        pocPhone: "01722222223",
      },
      {
        id: "SU-0003",
        category: "Decoration",
        name: "Nila Decorator",
        phone: "01733333333",
        email: "",
        location: "Mirpur",
        poc: "Nila",
        pocPhone: "01733333334",
      },
    ],
    cs: [],
    pos: [],
    frs: [],
    audit: [],
    routes: [
      {
        id: "RT-0001",
        name: "Mirpur – School",
        description: "Morning pick-up and afternoon drop",
        start: "Mirpur 10",
        end: "School gate",
        pickup: "07:10",
        drop: "14:30",
        supervisorId: "EMP-002",
        checkpoints: ["Mirpur 10", "Kazipara", "Agargaon"],
        capacity: 30,
      },
    ],
    members: [],
  };
}

const store = createBrowserStore<State>({
  key: "rooh-ops-store-v1",
  seed,
  migrate: (saved) =>
    repairIds(saved, [
      "customers",
      "vendors",
      "products",
      "suppliers",
      "deals",
      "requisitions",
      "cs",
      "pos",
      "frs",
      "routes",
    ]),
});
export const useOps = store.use;
export const getOps = store.get;
const nextId = createIdMaker(store);
type R = { ok: true; id?: string } | { ok: false; error: string };
const fail = (error: string): R => ({ ok: false, error });
const log = (byId: string, action: string, ref: string) =>
  store.set((s) => ({
    ...s,
    audit: [{ at: new Date().toISOString(), byId, action, ref }, ...s.audit].slice(0, 1000),
  }));
const isMobile = (m: string) => /^01\d{9}$/.test(m);

// ---------- Maths ----------
export const lineTotal = (l: Pick<Line, "qty" | "price" | "discount">) =>
  Math.max(0, l.qty * l.price - l.discount);
export function dealTotal(d: Pick<Deal, "lines" | "extraDiscount" | "discType">) {
  const sub = d.lines.reduce((a, l) => a + lineTotal(l), 0);
  const off = d.discType === "%" ? (sub * Math.min(100, d.extraDiscount)) / 100 : d.extraDiscount;
  return Math.max(0, Math.round(sub - off));
}
export const dealPaid = (d: Deal) => d.payments.reduce((a, p) => a + p.amount, 0);
export const dealDue = (d: Deal) => dealTotal(d) - dealPaid(d);
export const poTotal = (p: Pick<PO, "lines" | "vatPct" | "taxPct">) => {
  const sub = p.lines.reduce((a, l) => a + l.amount, 0);
  return Math.round(sub * (1 + (p.vatPct + p.taxPct) / 100));
};
export const frTotal = (f: Pick<FR, "lines">) => f.lines.reduce((a, l) => a + l.amount, 0);
/** Paid so far by SPs against one approved FR. */
export const spentOnFr = (frId: string, s: State = store.get()) =>
  s.frs
    .filter((x) => x.kind === "SP" && x.frId === frId && x.status !== "Rejected")
    .reduce((a, x) => a + frTotal(x), 0);
/** Best quote for a CS item = lowest price. */
export const bestQuote = (it: CsItem) =>
  [...it.quotes].filter((q) => q.supplierId && q.price > 0).sort((a, b) => a.price - b.price)[0];

export const ops = {
  // ----- parties & products -----
  addParty(kind: "customers" | "vendors", p: Omit<Party, "id">, editId?: string): R {
    if (!p.name.trim() || !isMobile(p.mobile))
      return fail("Name and an 11-digit mobile number (01XXXXXXXXX) are required");
    if (kind === "vendors" && (!p.address.trim() || !/^\S+@\S+\.\S+$/.test(p.email)))
      return fail("Vendor address and a valid email are required");
    if (editId && !store.get()[kind].some((x) => x.id === editId)) return fail("Record not found");
    if (store.get()[kind].some((x) => x.mobile === p.mobile && x.id !== editId))
      return fail("This mobile number is already saved");
    if (editId) {
      store.set((s) => ({
        ...s,
        [kind]: s[kind].map((x) => (x.id === editId ? { ...p, id: editId } : x)),
      }));
      return { ok: true, id: editId };
    }
    const id = nextId(kind === "customers" ? "CU" : "VN");
    store.set((s) => ({ ...s, [kind]: [{ ...p, id }, ...s[kind]] }));
    return { ok: true, id };
  },
  /** Only parties never used in a sale/purchase can be deleted, so old bills keep their names. */
  removeParty(kind: "customers" | "vendors", id: string, byId: string): R {
    const denied = deletionCheck(byId);
    if (denied) return fail(denied);
    if (store.get().deals.some((d) => d.partyId === id))
      return fail("Used in a sale or purchase — cannot delete");
    store.set((s) => archiveRow(s, kind, id));
    return { ok: true };
  },
  addProduct(p: Omit<Product, "id" | "qty">): R {
    if (!p.name.trim()) return fail("Product name is required");
    if (store.get().products.some((x) => x.name.toLowerCase() === p.name.trim().toLowerCase()))
      return fail("This product already exists");
    const id = nextId("PR");
    store.set((s) => ({ ...s, products: [...s.products, { ...p, id, qty: 0 }] }));
    return { ok: true };
  },
  updateProduct: (
    id: string,
    patch: Partial<Pick<Product, "name" | "description" | "sell" | "reorder">>,
  ) =>
    store.set((s) => ({
      ...s,
      products: s.products.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    })),
  editProduct(id: string, p: Pick<Product, "name" | "description" | "sell" | "reorder">): R {
    const name = p.name.trim();
    if (!name) return fail("Product name is required");
    if (p.sell < 0 || p.reorder < 0) return fail("Price and re-order level cannot be negative");
    const s = store.get();
    if (!s.products.some((x) => x.id === id)) return fail("Product not found");
    if (s.products.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase()))
      return fail("This product already exists");
    store.set((x) => ({
      ...x,
      products: x.products.map((o) => (o.id === id ? { ...o, ...p, name } : o)),
    }));
    return { ok: true };
  },
  /** Only a product never sold/bought and with no stock can be deleted, so history stays intact. */
  removeProduct(id: string, byId: string): R {
    const denied = deletionCheck(byId);
    if (denied) return fail(denied);
    const s = store.get(),
      p = s.products.find((x) => x.id === id);
    if (!p) return fail("Product not found");
    if (s.deals.some((d) => d.lines.some((l) => l.productId === id)))
      return fail("Used in a sale or purchase — cannot delete");
    if (p.qty > 0) return fail("Product still has stock — cannot delete");
    store.set((x) => archiveRow(x, "products", id));
    return { ok: true };
  },

  // ----- sales & purchases (stock moves here only) -----
  saveDeal(d: Omit<Deal, "id" | "payments">): R {
    if (!d.partyId) return fail(`Choose a ${d.kind === "Sale" ? "customer" : "vendor"}`);
    if (
      !d.lines.length ||
      d.lines.some(
        (l) =>
          !l.productId || l.qty <= 0 || l.price < 0 || l.discount < 0 || !Number.isInteger(l.qty),
      )
    )
      return fail("Each line needs an item, whole quantity and price");
    const s = store.get();
    if (d.kind === "Sale") {
      const need = new Map<string, number>();
      d.lines.forEach((l) => need.set(l.productId, (need.get(l.productId) ?? 0) + l.qty));
      for (const [pid, q] of need) {
        const p = s.products.find((x) => x.id === pid);
        if (!p || p.qty < q)
          return fail(`Not enough stock of ${p?.name ?? pid} (have ${p?.qty ?? 0})`);
      }
    }
    const total = dealTotal(d);
    if (!(d.paid >= 0) || d.paid > total) return fail("Paid amount cannot be more than the total");
    const refused = d.paid > 0 ? postingError(d.date, d.paid) : entryDateError(d.date);
    if (refused) return fail(refused);
    const id = nextId(d.kind === "Sale" ? "SL" : "PU");
    const sign = d.kind === "Sale" ? -1 : 1;
    store.set((x) => ({
      ...x,
      products: x.products.map((p) => {
        const q = d.lines.filter((l) => l.productId === p.id).reduce((a, l) => a + l.qty, 0);
        if (!q) return p;
        const buy =
          d.kind === "Purchase" ? d.lines.find((l) => l.productId === p.id)!.price : p.buy;
        return { ...p, qty: p.qty + sign * q, buy };
      }),
      deals: [
        { ...d, id, payments: d.paid > 0 ? [{ date: d.date, amount: d.paid }] : [] },
        ...x.deals,
      ],
    }));
    if (d.paid > 0) ops.toFinance(d.kind, id, d.paid, d.account, d.byId, d.date);
    log(d.byId, `${d.kind} saved · ৳${total}`, id);
    return { ok: true, id };
  },
  payDeal(id: string, amount: number, byId: string): R {
    const d = store.get().deals.find((x) => x.id === id);
    if (!d) return fail("Not found");
    if (!(amount > 0) || amount > dealDue(d)) return fail("Amount is more than what is due");
    const refused = postingError(today(), amount);
    if (refused) return fail(refused);
    store.set((s) => ({
      ...s,
      deals: s.deals.map((x) =>
        x.id === id ? { ...x, payments: [...x.payments, { date: today(), amount }] } : x,
      ),
    }));
    ops.toFinance(d.kind, id, amount, d.account, byId, today());
    log(byId, `${d.kind === "Sale" ? "Payment received" : "Bill paid"} · ৳${amount}`, id);
    return { ok: true };
  },
  /** Pending entry in Finance. Callers ask `postingError` first, so it cannot be refused here. */
  toFinance(
    kind: Deal["kind"],
    ref: string,
    amount: number,
    account: Account,
    byId: string,
    date: string,
  ) {
    if (kind === "Sale")
      finance.addIncome({
        kind: "General",
        date,
        head: "Store Sale",
        studentId: "",
        qty: 1,
        amount,
        account,
        campus: "Main Campus",
        note: ref,
        receivedBy: "Store",
        byId,
      });
    else
      finance.addExpense({
        date,
        head: "Store Purchase",
        subHead: "",
        type: "Stock purchase",
        to: ref,
        campus: "Main Campus",
        account,
        description: `Purchase ${ref}`,
        amount,
        byId,
      });
  },

  // ----- procurement -----
  addSupplier(p: Omit<Supplier, "id">, editId?: string): R {
    if (!p.name.trim() || !isMobile(p.phone))
      return fail("Supplier name and an 11-digit phone are required");
    if (p.pocPhone && !isMobile(p.pocPhone)) return fail("POC phone must be 11 digits");
    if (editId && !store.get().suppliers.some((x) => x.id === editId))
      return fail("Record not found");
    if (
      store
        .get()
        .suppliers.some(
          (x) => x.id !== editId && x.name.toLowerCase() === p.name.trim().toLowerCase(),
        )
    )
      return fail("This supplier already exists");
    if (editId) {
      store.set((s) => ({
        ...s,
        suppliers: s.suppliers.map((x) => (x.id === editId ? { ...p, id: editId } : x)),
      }));
      return { ok: true, id: editId };
    }
    const id = nextId("SU");
    store.set((s) => ({ ...s, suppliers: [...s.suppliers, { ...p, id }] }));
    return { ok: true };
  },
  /** Suppliers quoted in a CS, PO or FR/SP stay for the audit trail. */
  removeSupplier(id: string, byId: string): R {
    const denied = deletionCheck(byId);
    if (denied) return fail(denied);
    const s = store.get();
    if (
      s.cs.some((c) => c.items.some((it) => it.quotes.some((q) => q.supplierId === id))) ||
      s.pos.some((p) => p.supplierId === id) ||
      s.frs.some((f) => f.lines.some((l) => l.supplierId === id))
    )
      return fail("Used in a CS, PO or payment — cannot delete");
    store.set((x) => archiveRow(x, "suppliers", id));
    return { ok: true };
  },
  addRequisition(r: Omit<Requisition, "id" | "status" | "createdOn" | "checkedBy">): R {
    if (!r.requester.trim() || !r.location.trim())
      return fail("Requester and specific location are required");
    if (!r.lines.length || r.lines.some((l) => !l.item.trim() || !(l.qty > 0)))
      return fail("Each item needs a name and quantity");
    if (r.expected < today()) return fail("Expected date cannot be in the past");
    const id = nextId("MR");
    store.set((s) => ({
      ...s,
      requisitions: [
        { ...r, id, status: "Pending", createdOn: today(), checkedBy: "" },
        ...s.requisitions,
      ],
    }));
    log(r.byId, "Requisition submitted", id);
    return { ok: true, id };
  },
  decideRequisition(id: string, status: "Approved" | "Rejected", byId: string): R {
    const r = store.get().requisitions.find((x) => x.id === id);
    if (!r || r.status !== "Pending") return fail("Already decided");
    if (r.byId === byId) return fail("You raised this — another person must approve it");
    store.set((s) => ({
      ...s,
      requisitions: s.requisitions.map((x) =>
        x.id === id ? { ...x, status, checkedBy: byId } : x,
      ),
    }));
    log(byId, `Requisition ${status.toLowerCase()}`, id);
    return { ok: true };
  },
  addCS(c: Omit<CS, "id" | "status" | "checkedBy">): R {
    const r = store.get().requisitions.find((x) => x.id === c.reqId);
    if (!r || r.status !== "Approved") return fail("Choose an approved requisition");
    for (const it of c.items) {
      const q = it.quotes.filter((x) => x.supplierId && x.price > 0);
      if (q.length < 3) return fail(`${it.item}: three supplier quotes are needed`);
      if (new Set(q.map((x) => x.supplierId)).size !== q.length)
        return fail(`${it.item}: the three suppliers must be different`);
      if (!it.chosen) return fail(`${it.item}: choose a supplier`);
    }
    const id = nextId("CS");
    store.set((s) => ({
      ...s,
      cs: [{ ...c, id, status: "Pending", checkedBy: "" }, ...s.cs],
      requisitions: s.requisitions.map((x) => (x.id === c.reqId ? { ...x, status: "CS Done" } : x)),
    }));
    log(c.byId, "CS generated", id);
    return { ok: true, id };
  },
  decideCS(id: string, status: "Approved" | "Rejected", byId: string): R {
    const c = store.get().cs.find((x) => x.id === id);
    if (!c || c.status !== "Pending") return fail("Already decided");
    if (c.byId === byId) return fail("You made this CS — another person must approve it");
    store.set((s) => ({
      ...s,
      cs: s.cs.map((x) => (x.id === id ? { ...x, status, checkedBy: byId } : x)),
      requisitions:
        status === "Rejected"
          ? s.requisitions.map((r) => (r.id === c.reqId ? { ...r, status: "Approved" } : r))
          : s.requisitions,
    }));
    log(byId, `CS ${status.toLowerCase()}`, id);
    return { ok: true };
  },
  addPO(p: Omit<PO, "id" | "status">): R {
    const s = store.get(),
      c = s.cs.find((x) => x.id === p.csId);
    if (!c || c.status !== "Approved") return fail("Choose an approved CS");
    if (!c.items.some((it) => it.chosen === p.supplierId))
      return fail("This supplier was not chosen in the CS");
    if (!p.lines.length || p.lines.some((l) => !l.item || !(l.qty > 0) || !(l.amount > 0)))
      return fail("Each line needs item, quantity and amount");
    if (p.end < p.start) return fail("End date cannot be before start date");
    if (p.vatPct < 0 || p.taxPct < 0 || p.vatPct > 50 || p.taxPct > 50)
      return fail("VAT and tax must be 0–50%");
    const id = nextId("PO");
    store.set((x) => ({
      ...x,
      pos: [{ ...p, id, status: "Open" }, ...x.pos],
      requisitions: x.requisitions.map((r) => (r.id === p.reqId ? { ...r, status: "Ordered" } : r)),
    }));
    log(p.byId, `${p.type} issued · ৳${poTotal(p)}`, id);
    return { ok: true, id };
  },
  receivePO(id: string, byId: string) {
    store.set((s) => ({
      ...s,
      pos: s.pos.map((p) => (p.id === id ? { ...p, status: "Received" } : p)),
    }));
    log(byId, "Goods / work received", id);
  },
  addFR(f: Omit<FR, "id" | "status" | "checkedBy">): R {
    const s = store.get();
    if (!f.lines.length || f.lines.some((l) => !l.item || !l.supplierId || !(l.amount > 0)))
      return fail("Each line needs item, vendor and amount");
    const total = frTotal(f);
    if (f.kind === "FR") {
      const po = s.pos.find((p) => p.id === f.poId);
      if (!po) return fail("Choose the purchase/work order");
      const asked = s.frs
        .filter((x) => x.kind === "FR" && x.poId === f.poId && x.status !== "Rejected")
        .reduce((a, x) => a + frTotal(x), 0);
      if (asked + total > poTotal(po))
        return fail(`FR cannot exceed the order total (৳${poTotal(po) - asked} left)`);
    } else {
      const fr = s.frs.find((x) => x.id === f.frId);
      if (!fr || fr.kind !== "FR" || fr.status !== "Approved") return fail("Choose an approved FR");
      const po = s.pos.find((p) => p.id === fr.poId);
      if (po && po.status === "Open")
        return fail("Mark the order as received before paying the supplier");
      if (spentOnFr(fr.id) + total > frTotal(fr))
        return fail(
          `Payment cannot exceed the approved FR (৳${frTotal(fr) - spentOnFr(fr.id)} left)`,
        );
    }
    const id = nextId(f.kind);
    store.set((x) => ({ ...x, frs: [{ ...f, id, status: "Pending", checkedBy: "" }, ...x.frs] }));
    log(f.byId, `${f.kind} submitted · ৳${total}`, id);
    return { ok: true, id };
  },
  decideFR(id: string, status: "Approved" | "Rejected", byId: string): R {
    const f = store.get().frs.find((x) => x.id === id);
    if (!f || f.status !== "Pending") return fail("Already decided");
    if (f.byId === byId) return fail("You submitted this — another person must approve it");
    if (f.kind === "SP" && status === "Approved")
      for (const l of f.lines) {
        const refused = postingError(today(), l.amount);
        if (refused) return fail(refused);
      }
    store.set((s) => ({
      ...s,
      frs: s.frs.map((x) => (x.id === id ? { ...x, status, checkedBy: byId } : x)),
    }));
    if (f.kind === "SP" && status === "Approved") {
      const sup = store.get().suppliers;
      f.lines.forEach((l) =>
        finance.addExpense({
          date: today(),
          head: "Procurement",
          subHead: "",
          type: f.poId || "Supplier payment",
          to: sup.find((x) => x.id === l.supplierId)?.name ?? l.supplierId,
          campus: l.campus,
          account: l.mop === "CASH" ? "Cash" : "Bank",
          description: `${id} · ${l.item}`,
          amount: l.amount,
          byId,
        }),
      );
    }
    log(byId, `${f.kind} ${status.toLowerCase()}`, id);
    return { ok: true };
  },

  // ----- transport -----
  saveRoute(r: Omit<Route, "id"> & { id?: string }, byId: string): R {
    if (!r.name.trim() || !r.start.trim() || !r.end.trim())
      return fail("Route name, start and end address are required");
    if (!r.pickup || !r.drop) return fail("Pick-up and drop-off time are required");
    if (!(r.capacity > 0)) return fail("Seat capacity must be more than 0");
    if (
      store
        .get()
        .routes.some((x) => x.id !== r.id && x.name.toLowerCase() === r.name.trim().toLowerCase())
    )
      return fail("A route with this name exists");
    const id = r.id ?? nextId("RT");
    store.set((s) => ({
      ...s,
      routes: s.routes.some((x) => x.id === id)
        ? s.routes.map((x) => (x.id === id ? { ...r, id } : x))
        : [...s.routes, { ...r, id }],
    }));
    log(byId, "Route saved", id);
    return { ok: true };
  },
  /** A route with assigned riders cannot be deleted. */
  removeRoute(id: string, byId: string): R {
    const s = store.get();
    if (!s.routes.some((x) => x.id === id)) return fail("Route not found");
    if (s.members.some((m) => m.routeId === id))
      return fail("People are assigned to this route — remove them first");
    store.set((x) => archiveRow(x, "routes", id));
    log(byId, "Route deleted", id);
    return { ok: true };
  },
  assign(m: Omit<RouteMember, "since">, byId: string): R {
    const s = store.get(),
      route = s.routes.find((r) => r.id === m.routeId);
    if (!route) return fail("Choose a route");
    if (s.members.some((x) => x.personId === m.personId))
      return fail("Already on a route — remove them first");
    if (s.members.filter((x) => x.routeId === m.routeId).length >= route.capacity)
      return fail("This route is full");
    store.set((x) => ({ ...x, members: [...x.members, { ...m, since: today() }] }));
    log(byId, `${m.kind} ${m.personId} assigned`, m.routeId);
    return { ok: true };
  },
  unassign(personId: string, byId: string) {
    store.set((s) => ({ ...s, members: s.members.filter((m) => m.personId !== personId) }));
    log(byId, `${personId} removed from route`, "transport");
  },
};
