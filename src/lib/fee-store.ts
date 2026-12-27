// Demo Fees store kept in this browser (localStorage), same pattern as student-store.
// Replace with the school's own API; the server must re-validate everything and enforce `module.fees`.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { getStudents } from "./student-store";
import { approvalCheck, deletionCheck, can, getEmployee } from "./hr-store";
import { closedDate, entryDateError } from "./finance-store";
import { addMonths, isoDate, thisMonth, today } from "./dates";

export const PAY_MODES = ["Cash", "Bank", "bKash", "Nagad", "Other"] as const;
export type Approval = "Pending" | "Approved" | "Rejected";

export interface FeeType {
  id: string;
  name: string;
  approved: boolean;
  addedBy?: string | undefined;
  approvedBy?: string | undefined;
}
/** Global = every class; Specific = one class (and optionally one campus). */
export interface FeeInfo {
  id: string;
  scope: "Global" | "Specific";
  branchId: string;
  typeName: string;
  className: string;
  description: string;
  amount: number;
  recurring: boolean;
  active: boolean;
}
export interface Facility {
  id: string;
  name: string;
  amount: number;
  recurring: boolean;
  active: boolean;
  approved: boolean;
  addedBy?: string | undefined;
  approvedBy?: string | undefined;
}
export interface FacilityMember {
  studentId: string;
  facilityId: string;
  since: string;
}
export type InvoiceKind = "Regular" | "Dues" | "Extra";
/** One forwarded fee for one student for one month. */
export interface Invoice {
  id: string;
  studentId: string;
  month: string;
  typeName: string;
  description: string;
  amount: number;
  dueDate: string;
  kind: InvoiceKind;
  createdOn: string;
}
export interface PaymentLine {
  invoiceId: string;
  amount: number;
}
export interface Payment {
  id: string;
  receiptNo: string;
  studentId: string;
  date: string;
  mode: string;
  reference: string;
  lines: PaymentLine[];
  total: number;
  collectedBy: string;
  collectedById?: string | undefined;
  decidedBy?: string | undefined;
  decidedOn?: string | undefined;
  status: Approval;
  note: string;
}
export interface DiscountType {
  id: string;
  name: string;
}
/** Financial aid: a discount on one fee type for one student. */
export interface Discount {
  id: string;
  studentId: string;
  typeName: string;
  applicableFor: string;
  mode: "%" | "Fixed";
  value: number;
  status: Approval;
  createdOn: string;
  /** Day the Chairman approved it. A discount applies only to bills made on or after this day. */
  decidedOn?: string | undefined;
  recommendedBy?: string;
  reason?: string;
}

interface State extends WithArchive {
  feeTypes: FeeType[];
  feeInfos: FeeInfo[];
  facilities: Facility[];
  members: FacilityMember[];
  invoices: Invoice[];
  payments: Payment[];
  discountTypes: DiscountType[];
  discounts: Discount[];
  receiptSeq: number;
  settings: FeeSettings;
}
export const SMS_PROVIDERS = [
  "Not connected",
  "Greenweb SMS",
  "BulkSMSBD",
  "MiMSMS",
  "Onnorokom SMS",
  "SSL Wireless",
  "Other (custom API)",
] as const;
/** Per-provider connection details, so the school can switch gateways any time without re-typing. */
export interface SmsProfile {
  senderId: string;
  apiUrl: string;
  username: string;
}
export const emptySmsProfile = (): SmsProfile => ({ senderId: "ROOH", apiUrl: "", username: "" });
/** Admin settings. The SMS API key is never kept here — it lives on the school's server as SMS_API_KEY. */
export interface FeeSettings {
  graceDays: number;
  smsProvider: string;
  smsSenderId: string;
  smsApiUrl: string;
  dueTemplate: string;
  smsProfiles: Record<string, SmsProfile>;
}
export const DEFAULT_FEE_SETTINGS: FeeSettings = {
  graceDays: 5,
  smsProvider: "Not connected",
  smsSenderId: "ROOH",
  smsApiUrl: "",
  dueTemplate:
    "Dear Guardian, {name} ({id}) has ৳{due} fees due for {months}. Please pay to avoid account lock. - ROOH School",
  smsProfiles: {},
};
/** Profile for the active provider, falling back to the legacy flat fields. */
export const activeSmsProfile = (s: FeeSettings): SmsProfile =>
  s.smsProfiles[s.smsProvider] ?? { senderId: s.smsSenderId, apiUrl: s.smsApiUrl, username: "" };

const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();

const seed = (): State => {
  const types = [
    "Admission Fee",
    "Session Fee",
    "Tuition Fee",
    "Transport (Pick & Drop)",
    "Transport (Drop)",
    "Exam Fee",
  ];
  const tuition: Record<string, number> = {
    PG: 4500,
    Nursery: 4500,
    KG: 5000,
    "Grade 1": 5500,
    "Grade 2": 5500,
    "Grade 3": 6000,
    "Grade 4": 6000,
    "Grade 5": 6500,
  };
  const infos: FeeInfo[] = [
    ...Object.entries(tuition).map(([c, a], i) => ({
      id: `FI-T${i}`,
      scope: "Specific" as const,
      branchId: "",
      typeName: "Tuition Fee",
      className: c,
      description: `Monthly tuition — ${c}`,
      amount: a,
      recurring: true,
      active: true,
    })),
    {
      id: "FI-S",
      scope: "Global",
      branchId: "",
      typeName: "Session Fee",
      className: "",
      description: "Yearly session fee",
      amount: 12000,
      recurring: false,
      active: true,
    },
    {
      id: "FI-A",
      scope: "Global",
      branchId: "",
      typeName: "Admission Fee",
      className: "",
      description: "One-time admission fee",
      amount: 25000,
      recurring: false,
      active: true,
    },
  ];
  const facilities: Facility[] = [
    { id: "FC-1", name: "Karate", amount: 1500, recurring: true, active: true, approved: true },
    { id: "FC-2", name: "Nasheed", amount: 800, recurring: true, active: true, approved: true },
    {
      id: "FC-3",
      name: "Hostel Fee",
      amount: 9000,
      recurring: true,
      active: true,
      approved: false,
    },
  ];
  // Forward last month's and this month's tuition for the demo students; last month is paid.
  const studs = getStudents().students.filter((s) => s.status === "Active");
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];
  const m0 = addMonths(thisMonth(), -1),
    m1 = thisMonth();
  let seq = 0;
  studs.forEach((s) => {
    const amt = tuition[s.className] ?? 5000;
    [m0, m1].forEach((m) =>
      invoices.push({
        id: `IN-${s.id}-${m}`,
        studentId: s.id,
        month: m,
        typeName: "Tuition Fee",
        description: `Monthly tuition — ${s.className}`,
        amount: amt,
        dueDate: `${m}-10`,
        kind: "Regular",
        createdOn: `${m}-01`,
      }),
    );
    seq++;
    payments.push({
      id: `PY-${seq}`,
      receiptNo: `RCT-${today().slice(0, 4)}-${String(seq).padStart(4, "0")}`,
      studentId: s.id,
      date: `${m0}-08`,
      mode: "Cash",
      reference: "",
      lines: [{ invoiceId: `IN-${s.id}-${m0}`, amount: amt }],
      total: amt,
      collectedBy: "Accounts Office",
      status: "Approved",
      note: "",
    });
  });
  return {
    feeTypes: types.map((n, i) => ({ id: `FT-${i + 1}`, name: n, approved: true })),
    feeInfos: infos,
    facilities,
    members: studs[0] ? [{ studentId: studs[0].id, facilityId: "FC-1", since: m0 }] : [],
    invoices,
    payments,
    discountTypes: [
      "Employee Discount",
      "Siblings Discount",
      "Special Discount",
      "Tuition Fee Waiver",
      "School Supplies",
    ].map((n, i) => ({ id: `DT-${i + 1}`, name: n })),
    discounts: studs[1]
      ? [
          {
            id: "DS-1",
            studentId: studs[1].id,
            typeName: "Siblings Discount",
            applicableFor: "Tuition Fee",
            mode: "%",
            value: 10,
            status: "Approved",
            createdOn: today(),
            decidedOn: "2000-01-01",
          },
        ]
      : [],
    receiptSeq: seq,
    settings: DEFAULT_FEE_SETTINGS,
  };
};

/** Saves from before each SMS provider had its own settings kept one flat set; give it to the active provider. */
function migrate(saved: State): State {
  const { smsProvider, smsApiUrl, smsSenderId } = saved.settings;
  const smsProfiles = { ...saved.settings.smsProfiles };
  if (
    smsProvider !== "Not connected" &&
    !smsProfiles[smsProvider] &&
    (smsApiUrl || smsSenderId !== "ROOH")
  )
    smsProfiles[smsProvider] = { senderId: smsSenderId, apiUrl: smsApiUrl, username: "" };
  return { ...saved, settings: { ...saved.settings, smsProfiles } };
}

const store = createBrowserStore<State>({ key: "rooh-fee-store-v1", seed, migrate });
export const useFees = store.use;
export const getFees = store.get;

// ---------- Money maths (one place, the server must use the same rules) ----------
/**
 * Discount on an invoice from approved financial aid for the same fee type. Only bills made on or
 * after the day the discount was approved get it; older bills, paid or not, keep their amount.
 */
export function discountOn(inv: Invoice, s: State = store.get()) {
  return s.discounts
    .filter(
      (d) =>
        d.status === "Approved" &&
        d.studentId === inv.studentId &&
        d.applicableFor === inv.typeName &&
        inv.createdOn >= (d.decidedOn ?? d.createdOn),
    )
    .reduce((a, d) => a + (d.mode === "%" ? Math.round((inv.amount * d.value) / 100) : d.value), 0);
}
/** Paid balances use approved collections only. The explicit false option includes reservations. */
export function paidOn(invId: string, s: State = store.get(), approvedOnly = true) {
  return s.payments
    .filter((p) => (approvedOnly ? p.status === "Approved" : p.status !== "Rejected"))
    .flatMap((p) => p.lines)
    .filter((l) => l.invoiceId === invId)
    .reduce((a, l) => a + l.amount, 0);
}
export function pendingOn(invId: string, s: State = store.get()) {
  return s.payments
    .filter((p) => p.status === "Pending")
    .flatMap((p) => p.lines)
    .filter((l) => l.invoiceId === invId)
    .reduce((a, l) => a + l.amount, 0);
}
export function balanceOf(inv: Invoice, s: State = store.get()) {
  const net = Math.max(0, inv.amount - discountOn(inv, s));
  const paid = paidOn(inv.id, s);
  const pending = pendingOn(inv.id, s);
  return {
    net,
    paid,
    pending,
    collectible: Math.max(0, net - paid - pending),
    discount: inv.amount - net,
    due: Math.max(0, net - paid),
  };
}
export function studentDues(studentId: string, s: State = store.get()) {
  const rows = s.invoices
    .filter((i) => i.studentId === studentId)
    .map((i) => ({ inv: i, ...balanceOf(i, s) }))
    .sort((a, b) => a.inv.month.localeCompare(b.inv.month));
  const open = rows.filter((r) => r.due > 0);
  const lastPay = s.payments
    .filter((p) => p.studentId === studentId && p.status === "Approved")
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return {
    rows,
    open,
    due: open.reduce((a, r) => a + r.due, 0),
    months: [...new Set(open.map((r) => r.inv.month))],
    lastPay,
  };
}
/** Guardian-app view of a student's forwarded fees (same maths as staff pages). */
export function portalFeeItems(studentId: string, s: State = store.get()) {
  const today = isoDate();
  return s.invoices
    .filter((i) => i.studentId === studentId)
    .map((inv) => {
      const b = balanceOf(inv, s);
      const pay = s.payments
        .filter((p) => p.status === "Approved" && p.lines.some((l) => l.invoiceId === inv.id))
        .sort((a, z) => z.date.localeCompare(a.date))[0];
      const status =
        b.due === 0
          ? ("paid" as const)
          : inv.dueDate > today && inv.month > thisMonth()
            ? ("upcoming" as const)
            : ("due" as const);
      return {
        id: inv.id,
        month: monthLabel(inv.month),
        type: inv.typeName + (b.discount ? " (after discount)" : ""),
        amount: b.due === 0 ? b.net : b.due,
        dueDate: inv.dueDate,
        status,
        pendingAmount: b.pending,
        approvedAmount: b.paid,
        paidOn: pay?.date,
        receiptNo: pay?.receiptNo,
      };
    });
}
export const smsText = (t: string, v: Record<string, string>) =>
  t.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");
export const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y!, mo! - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
};

// ---------- Actions ----------
/** One student pays one fee type once a month, whatever its kind or description. */
const dupKey = (i: Pick<Invoice, "studentId" | "month" | "typeName">) =>
  `${i.studentId}|${i.month}|${i.typeName}`;
/** Maker-checker for the price list: an approver other than the person who added the row. */
export function priceApprovalCheck(row: FeeType | Facility | undefined, byId: string) {
  if (!row || row.approved) return "Already approved or missing";
  const employee = getEmployee(byId);
  if (!employee) return "Unknown approver";
  if (row.addedBy === byId) return "You added this — another person must approve it";
  return approvalCheck(employee, 0);
}
export const fees = {
  addFeeType(name: string, byId: string) {
    if (store.get().feeTypes.some((t) => t.name.toLowerCase() === name.toLowerCase()))
      return "This fee type already exists";
    store.set((s) => ({
      ...s,
      feeTypes: [...s.feeTypes, { id: uid("FT-"), name, approved: false, addedBy: byId }],
    }));
    return null;
  },
  approveFeeType(id: string, byId: string) {
    const denied = priceApprovalCheck(
      store.get().feeTypes.find((t) => t.id === id),
      byId,
    );
    if (denied) return denied;
    store.set((s) => ({
      ...s,
      feeTypes: s.feeTypes.map((t) =>
        t.id === id ? { ...t, approved: true, approvedBy: byId } : t,
      ),
    }));
    return null;
  },
  removeFeeType(id: string, byId: string) {
    const denied = deletionCheck(byId);
    if (denied) return denied;
    const t = store.get().feeTypes.find((x) => x.id === id);
    if (t && store.get().feeInfos.some((f) => f.typeName === t.name))
      return "Fee amounts still use this type";
    store.set((s) => archiveRow(s, "feeTypes", id));
    return null;
  },
  saveFeeInfo(f: Omit<FeeInfo, "id"> & { id?: string | undefined }) {
    store.set((s) => ({
      ...s,
      feeInfos: f.id
        ? s.feeInfos.map((x) => (x.id === f.id ? { ...x, ...f, id: x.id } : x))
        : [...s.feeInfos, { ...f, id: uid("FI-") }],
    }));
  },
  toggleFeeInfo(id: string) {
    store.set((s) => ({
      ...s,
      feeInfos: s.feeInfos.map((x) => (x.id === id ? { ...x, active: !x.active } : x)),
    }));
  },
  /** A changed amount is a new price, so another person has to approve it again. */
  saveFacility(
    f: Pick<Facility, "name" | "amount" | "recurring" | "active"> & { id?: string | undefined },
    byId: string,
  ) {
    if (
      store
        .get()
        .facilities.some((x) => x.id !== f.id && x.name.toLowerCase() === f.name.toLowerCase())
    )
      return "This facility already exists";
    store.set((s) => ({
      ...s,
      facilities: f.id
        ? s.facilities.map((x) => {
            if (x.id !== f.id) return x;
            const saved = { ...x, ...f, id: x.id };
            return f.amount === x.amount
              ? saved
              : { ...saved, approved: false, addedBy: byId, approvedBy: undefined };
          })
        : [...s.facilities, { ...f, id: uid("FC-"), approved: false, addedBy: byId }],
    }));
    return null;
  },
  approveFacility(id: string, byId: string) {
    const denied = priceApprovalCheck(
      store.get().facilities.find((x) => x.id === id),
      byId,
    );
    if (denied) return denied;
    store.set((s) => ({
      ...s,
      facilities: s.facilities.map((x) =>
        x.id === id ? { ...x, approved: true, approvedBy: byId } : x,
      ),
    }));
    return null;
  },
  join(studentId: string, facilityId: string) {
    if (store.get().members.some((m) => m.studentId === studentId && m.facilityId === facilityId))
      return "Already enrolled";
    store.set((s) => ({
      ...s,
      members: [...s.members, { studentId, facilityId, since: thisMonth() }],
    }));
    return null;
  },
  leave(studentId: string, facilityId: string) {
    store.set((s) => ({
      ...s,
      members: s.members.filter((m) => !(m.studentId === studentId && m.facilityId === facilityId)),
    }));
  },
  /**
   * Adds invoices. A student who already has the same fee type for the month is skipped and listed in
   * `skipped`, whatever the description or kind. Closed months and zero amounts are skipped too.
   */
  forward(list: Omit<Invoice, "id" | "createdOn">[]) {
    const have = new Set(store.get().invoices.map(dupKey));
    const skipped = new Set<string>();
    const add: Invoice[] = [];
    for (const i of list) {
      if (i.amount <= 0 || closedDate(`${i.month}-01`)) continue;
      const key = dupKey(i);
      if (have.has(key)) skipped.add(i.studentId);
      else {
        have.add(key);
        add.push({ ...i, id: uid("IN-"), createdOn: today() });
      }
    }
    if (add.length) store.set((s) => ({ ...s, invoices: [...s.invoices, ...add] }));
    return { added: add.length, skipped: [...skipped] };
  },
  removeInvoice(id: string, byId: string) {
    const denied = deletionCheck(byId);
    if (denied) return denied;
    const invoice = store.get().invoices.find((i) => i.id === id);
    if (invoice && closedDate(`${invoice.month}-01`)) return "This accounting period is closed";
    if (paidOn(id, store.get(), false) > 0) return "Money was already collected against this fee";
    store.set((s) => archiveRow(s, "invoices", id));
    return null;
  },
  collect(p: Omit<Payment, "id" | "receiptNo" | "total" | "status">) {
    const s = store.get();
    const collector = p.collectedById ? getEmployee(p.collectedById) : null;
    if (!collector || !can(collector, "fees.collect"))
      return { error: "You do not have fee collection permission" };
    const wrongDate = entryDateError(p.date);
    if (wrongDate) return { error: wrongDate };
    if (p.lines.some((l) => !Number.isFinite(l.amount) || l.amount < 0))
      return { error: "Enter valid collection amounts" };
    const lines = p.lines.filter((l) => l.amount > 0);
    if (new Set(lines.map((l) => l.invoiceId)).size !== lines.length)
      return { error: "Duplicate fee lines are not allowed" };
    if (!lines.length) return { error: "Enter an amount to collect" };
    for (const l of lines) {
      const inv = s.invoices.find((i) => i.id === l.invoiceId);
      if (!inv || inv.studentId !== p.studentId) return { error: "Unknown fee line" };
      if (l.amount > balanceOf(inv, s).collectible)
        return {
          error: `${inv.typeName} (${monthLabel(inv.month)}) exceeds the available due after pending collections`,
        };
    }
    const seq = s.receiptSeq + 1;
    const pay: Payment = {
      ...p,
      collectedBy: collector.name,
      collectedById: collector.id,
      decidedBy: undefined,
      decidedOn: undefined,
      lines,
      id: uid("PY-"),
      receiptNo: `RCT-${today().slice(0, 4)}-${String(seq).padStart(4, "0")}`,
      total: lines.reduce((a, l) => a + l.amount, 0),
      status: "Pending",
    };
    store.set((x) => ({ ...x, payments: [pay, ...x.payments], receiptSeq: seq }));
    return { payment: pay };
  },
  paymentDecisionCheck(id: string, byId: string): string | null {
    const payment = store.get().payments.find((p) => p.id === id),
      employee = getEmployee(byId);
    if (!payment || payment.status !== "Pending")
      return "This payment is already decided or missing";
    if (!employee) return "Unknown approver";
    const denied = approvalCheck(employee, payment.total);
    if (denied) return denied;
    if (closedDate(payment.date)) return "This accounting period is closed";
    if (!payment.collectedById)
      return "Collector Employee ID is missing; this legacy collection must be reviewed before approval";
    if (payment.collectedById === byId) return "Another approver must decide your collection";
    return null;
  },
  decidePayment(id: string, status: "Approved" | "Rejected", byId: string): string | null {
    const denied = fees.paymentDecisionCheck(id, byId);
    if (denied) return denied;
    if (status === "Approved") {
      const payment = store.get().payments.find((p) => p.id === id);
      if (!payment) return "Payment not found";
      for (const line of payment.lines) {
        const invoice = store
          .get()
          .invoices.find((i) => i.id === line.invoiceId && i.studentId === payment.studentId);
        if (!invoice || line.amount > balanceOf(invoice).due)
          return "Collection exceeds the current approved balance; review this payment";
      }
    }
    store.set((s) => ({
      ...s,
      payments: s.payments.map((p) =>
        p.id === id ? { ...p, status, decidedBy: byId, decidedOn: new Date().toISOString() } : p,
      ),
    }));
    return null;
  },
  addDiscountType(name: string) {
    if (store.get().discountTypes.some((t) => t.name.toLowerCase() === name.toLowerCase()))
      return "This discount type already exists";
    store.set((s) => ({ ...s, discountTypes: [...s.discountTypes, { id: uid("DT-"), name }] }));
    return null;
  },
  removeDiscountType(id: string, byId: string) {
    const denied = deletionCheck(byId);
    if (denied) return denied;
    const t = store.get().discountTypes.find((x) => x.id === id);
    if (t && store.get().discounts.some((d) => d.typeName === t.name))
      return "Students still have this discount";
    store.set((s) => archiveRow(s, "discountTypes", id));
    return null;
  },
  recommendDiscount(
    studentIds: string[],
    d: Omit<Discount, "id" | "studentId" | "status" | "createdOn">,
    byId: string,
  ) {
    const employee = getEmployee(byId);
    if (!employee || !can(employee, "fees.discount"))
      return { error: "You do not have discount recommendation permission" };
    if (!d.reason?.trim()) return { error: "A recommendation reason is required" };
    if (!Number.isFinite(d.value) || d.value <= 0 || (d.mode === "%" && d.value > 100))
      return { error: "Enter a valid discount amount" };
    if (
      !studentIds.length ||
      studentIds.some((id) => !getStudents().students.some((s) => s.id === id))
    )
      return { error: "Choose valid students" };
    return { count: fees.assignDiscount(studentIds, { ...d, recommendedBy: byId }) };
  },
  assignDiscount(
    studentIds: string[],
    d: Omit<Discount, "id" | "studentId" | "status" | "createdOn">,
  ) {
    const have = store.get().discounts;
    const add = studentIds
      .filter(
        (id) =>
          !have.some(
            (x) =>
              x.studentId === id &&
              x.applicableFor === d.applicableFor &&
              x.typeName === d.typeName &&
              x.status !== "Rejected",
          ),
      )
      .map((studentId) => ({
        ...d,
        studentId,
        id: uid("DS-"),
        status: "Pending" as const,
        createdOn: today(),
      }));
    if (add.length) store.set((s) => ({ ...s, discounts: [...add, ...s.discounts] }));
    return add.length;
  },
  decideDiscount(id: string, status: "Approved" | "Rejected", byId: string) {
    const employee = getEmployee(byId),
      row = store.get().discounts.find((d) => d.id === id);
    if (employee?.role !== "super_admin") return "Only the Chairman may decide this recommendation";
    if (!row || row.status !== "Pending") return "This recommendation is already decided";
    if (row.recommendedBy === byId) return "Another approver must decide your recommendation";
    store.set((s) => ({
      ...s,
      discounts: s.discounts.map((d) =>
        d.id === id
          ? { ...d, status, decidedOn: status === "Approved" ? today() : d.decidedOn }
          : d,
      ),
    }));
    return null;
  },
  saveSettings(patch: Partial<FeeSettings>) {
    store.set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  },
  removeDiscount(id: string, byId: string) {
    const denied = deletionCheck(byId);
    if (denied) return denied;
    const row = store.get().discounts.find((d) => d.id === id);
    if (!row || row.status === "Approved") return "Approved discounts cannot be removed";
    store.set((s) => archiveRow(s, "discounts", id));
    return null;
  },
};

export const __resetFees = store.reset;
