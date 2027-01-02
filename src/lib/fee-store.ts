// Demo Fees store kept in this browser (localStorage), same pattern as student-store.
// Replace with the school's own API; the server must re-validate everything and enforce `module.fees`.
import { createBrowserStore } from "./browser-store";
import { type WithArchive } from "./archive";
import { getStudents } from "./student-store";
import { approvalCheck, can, getEmployee } from "./hr-store";
import { closedDate, entryDateError, keyFor, releaseKey } from "./finance-store";
import {
  addDiscountTypeFn,
  addFeeTypeFn,
  approveFacilityFn,
  approveFeeTypeFn,
  joinFacilityFn,
  leaveFacilityFn,
  loadFeeConfigFn,
  removeConcessionFn,
  removeDiscountTypeFn,
  removeFeeTypeFn,
  saveFacilityFn,
  saveFeeAmountFn,
  saveFeeSettingsFn,
  toggleFeeAmountFn,
} from "./fee-config.functions";
import {
  addChargesFn,
  collectFeeFn,
  decideConcessionFn,
  decideFeeReceiptFn,
  loadFeeStateFn,
  recommendConcessionFn,
  voidChargeFn,
} from "./finance-fees.functions";
import { isoDate, thisMonth } from "./dates";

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
  recommendedBy?: string | undefined;
  reason?: string | undefined;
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
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];
  return {
    feeTypes: types.map((n, i) => ({ id: `FT-${i + 1}`, name: n, approved: true })),
    feeInfos: infos,
    facilities,
    members: [],
    invoices,
    payments,
    discountTypes: [
      "Employee Discount",
      "Siblings Discount",
      "Special Discount",
      "Tuition Fee Waiver",
      "School Supplies",
    ].map((n, i) => ({ id: `DT-${i + 1}`, name: n })),
    discounts: [],
    receiptSeq: 0,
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
/** Raised on sign-out, so an answer still on its way for the earlier login is not kept. */
let login = 0;

// ---------- Money maths (one place, the server must use the same rules) ----------
/** The records the maths reads. The guardian portal fills it from the server for one student. */
export type FeeFacts = Pick<State, "invoices" | "payments" | "discounts">;
/**
 * Discount on an invoice from approved financial aid for the same fee type. Only bills made on or
 * after the day the discount was approved get it; older bills, paid or not, keep their amount.
 */
export function discountOn(inv: Invoice, s: FeeFacts = store.get()) {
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
export function paidOn(invId: string, s: FeeFacts = store.get(), approvedOnly = true) {
  return s.payments
    .filter((p) => (approvedOnly ? p.status === "Approved" : p.status !== "Rejected"))
    .flatMap((p) => p.lines)
    .filter((l) => l.invoiceId === invId)
    .reduce((a, l) => a + l.amount, 0);
}
export function pendingOn(invId: string, s: FeeFacts = store.get()) {
  return s.payments
    .filter((p) => p.status === "Pending")
    .flatMap((p) => p.lines)
    .filter((l) => l.invoiceId === invId)
    .reduce((a, l) => a + l.amount, 0);
}
export function balanceOf(inv: Invoice, s: FeeFacts = store.get()) {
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
export function portalFeeItems(studentId: string, s: FeeFacts = store.get()) {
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
/** Maker-checker for the price list: an approver other than the person who added the row. */
export function priceApprovalCheck(row: FeeType | Facility | undefined, byId: string) {
  if (!row || row.approved) return "Already approved or missing";
  const employee = getEmployee(byId);
  if (!employee) return "Unknown approver";
  if (row.addedBy === byId) return "You added this — another person must approve it";
  return approvalCheck(employee, 0);
}
const serverBusy = () => ({
  ok: false as const,
  message: "The school server is busy. Please try again.",
});

/** Re-reads the fee price list, facilities, discounts and settings from the server. The server is the source of truth. */
/** Shown wherever server fee data failed to load. The browser copy is not trusted after that. */
export const FEE_SYNC_FAILED =
  "Fee data could not be loaded from the server. Check the connection and try again; nothing shown here is confirmed until it loads.";

/** Returns the problem, or null when the fee types and settings were loaded from the server. */
export async function refreshFeeConfig(): Promise<string | null> {
  const asked = login;
  const res = await loadFeeConfigFn().catch(() => null);
  if (asked !== login) return FEE_SYNC_FAILED;
  if (!res) return FEE_SYNC_FAILED;
  if (!res.ok) return res.message;
  store.set((s) => ({
    ...s,
    feeTypes: res.types.map((t): FeeType => ({
      id: t.id,
      name: t.name,
      approved: t.approved,
      addedBy: t.addedBy,
      approvedBy: t.approvedBy ?? undefined,
    })),
    feeInfos: res.amounts.map((a): FeeInfo => ({ ...a })),
    discountTypes: res.discountTypes.map((t): DiscountType => ({ id: t.id, name: t.name })),
    facilities: res.facilities.map((f): Facility => ({
      id: f.id,
      name: f.name,
      amount: f.amount,
      recurring: f.recurring,
      active: f.active,
      approved: f.approved,
      addedBy: f.addedBy,
      approvedBy: f.approvedBy ?? undefined,
    })),
    members: res.facilities.flatMap((f) =>
      f.members.map((m): FacilityMember => ({
        studentId: m.studentId,
        facilityId: f.id,
        since: m.since,
      })),
    ),
    discounts: res.discounts.map((d): Discount => ({
      id: d.id,
      studentId: d.studentId,
      typeName: d.typeName,
      applicableFor: d.applicableFor,
      mode: d.mode,
      value: d.value,
      status: d.status,
      createdOn: d.createdOn,
      decidedOn: d.decidedOn ?? undefined,
      recommendedBy: d.recommendedBy ?? undefined,
      reason: d.reason,
    })),
    settings: { ...res.settings },
  }));
  return null;
}

export const fees = {
  /** Adds a fee type as Pending. The server checks the name and records who added it. */
  async addFeeType(name: string): Promise<string | null> {
    const res = await addFeeTypeFn({ data: { name } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  /** Approval is by another person; the server refuses the person who added the type. */
  async approveFeeType(id: string): Promise<string | null> {
    const res = await approveFeeTypeFn({ data: { id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  /** Archives the type. The server refuses while any fee amount still uses it. */
  async removeFeeType(id: string): Promise<string | null> {
    const res = await removeFeeTypeFn({ data: { id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  async saveFeeInfo(f: Omit<FeeInfo, "id"> & { id?: string | undefined }): Promise<string | null> {
    const res = await saveFeeAmountFn({ data: { ...f, id: f.id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  async toggleFeeInfo(id: string): Promise<string | null> {
    const res = await toggleFeeAmountFn({ data: { id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  /** A changed amount is a new price, so another person has to approve it again. The server checks it. */
  async saveFacility(
    f: Pick<Facility, "name" | "amount" | "recurring" | "active"> & { id?: string | undefined },
  ): Promise<string | null> {
    const res = await saveFacilityFn({ data: { ...f, id: f.id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  async approveFacility(id: string): Promise<string | null> {
    const res = await approveFacilityFn({ data: { id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  async join(studentId: string, facilityId: string): Promise<string | null> {
    const res = await joinFacilityFn({ data: { studentId, facilityId } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  async leave(studentId: string, facilityId: string): Promise<string | null> {
    const res = await leaveFacilityFn({ data: { studentId, facilityId } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  /**
   * Adds invoices. A student who already has the same fee type for the month is skipped and listed in
   * `skipped`, whatever the description or kind. Closed months and zero amounts are skipped too.
   */
  async forward(
    list: Omit<Invoice, "id" | "createdOn">[],
  ): Promise<{ added: number; skipped: string[]; error?: string }> {
    const items = list.filter((i) => i.amount > 0 && !closedDate(`${i.month}-01`));
    if (!items.length) return { added: 0, skipped: [] };
    const res = await addChargesFn({ data: { items } });
    if (!res.ok) return { added: 0, skipped: [], error: res.message };
    const known = new Set(store.get().invoices.map((i) => i.id));
    const fresh = res.rows.filter((r) => !known.has(r.id)).map((r) => ({ ...r }));
    if (fresh.length) store.set((s) => ({ ...s, invoices: [...s.invoices, ...fresh] }));
    return {
      added: res.rows.filter((r) => r.inserted).length,
      skipped: [...new Set(res.rows.filter((r) => !r.inserted).map((r) => r.studentId))],
    };
  },
  /** Removes an invoice through the server's void rule (closed months and collected money are refused). */
  async removeInvoice(id: string): Promise<string | null> {
    const res = await voidChargeFn({ data: { id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFees();
    return null;
  },
  async collect(
    p: Omit<Payment, "id" | "receiptNo" | "total" | "status">,
  ): Promise<{ payment?: Payment; error?: string }> {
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
    // Same request sent twice (double tap, retry) reuses one key, so the server writes one receipt.
    // A dropped connection keeps the key; an answered request frees it.
    const fingerprint = `fee-collect|${JSON.stringify([p.studentId, p.date, p.mode, p.reference, p.note, lines])}`;
    let res;
    try {
      res = await collectFeeFn({
        data: {
          studentId: p.studentId,
          day: p.date,
          mode: p.mode as CollectMode,
          reference: p.reference,
          note: p.note,
          lines: lines.map((l) => ({ chargeId: l.invoiceId, amount: l.amount })),
          idempotencyKey: keyFor(fingerprint),
        },
      });
    } catch {
      return {
        error: "Could not reach the server. Try again; the receipt will not be duplicated.",
      };
    }
    releaseKey(fingerprint);
    if (!res.ok) return { error: res.message };
    const pay: Payment = {
      ...p,
      collectedBy: collector.name,
      collectedById: collector.id,
      decidedBy: undefined,
      decidedOn: undefined,
      lines,
      id: res.id,
      receiptNo: res.receiptNo,
      total: lines.reduce((a, l) => a + l.amount, 0),
      status: "Pending",
    };
    if (!store.get().payments.some((x) => x.id === pay.id))
      store.set((x) => ({ ...x, payments: [pay, ...x.payments] }));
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
  async decidePayment(
    id: string,
    status: "Approved" | "Rejected",
    byId: string,
  ): Promise<string | null> {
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
    let res;
    try {
      res = await decideFeeReceiptFn({ data: { id, decision: status } });
    } catch {
      return "Could not reach the server. Refresh the page to see the current status.";
    }
    if (!res.ok) return res.message;
    store.set((s) => ({
      ...s,
      payments: s.payments.map((p) =>
        p.id === id ? { ...p, status, decidedBy: byId, decidedOn: new Date().toISOString() } : p,
      ),
    }));
    return null;
  },
  async addDiscountType(name: string): Promise<string | null> {
    const res = await addDiscountTypeFn({ data: { name } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  async removeDiscountType(id: string): Promise<string | null> {
    const res = await removeDiscountTypeFn({ data: { id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  /** Recommends one discount per student. Each one is checked and saved on the server as Pending. */
  async recommendDiscount(
    studentIds: string[],
    d: Omit<Discount, "id" | "studentId" | "status" | "createdOn">,
  ): Promise<{ count?: number; error?: string }> {
    if (!d.reason?.trim()) return { error: "A recommendation reason is required" };
    if (!Number.isFinite(d.value) || d.value <= 0 || (d.mode === "%" && d.value > 100))
      return { error: "Enter a valid discount amount" };
    if (
      !studentIds.length ||
      studentIds.some((id) => !getStudents().students.some((s) => s.id === id))
    )
      return { error: "Choose valid students" };
    let count = 0;
    for (const studentId of studentIds) {
      const res = await recommendConcessionFn({
        data: {
          studentId,
          discountType: d.typeName,
          applicableFor: d.applicableFor,
          mode: d.mode,
          value: d.value,
          reason: d.reason,
        },
      }).catch(serverBusy);
      if (!res.ok) {
        await refreshFeeConfig();
        return count ? { count, error: res.message } : { error: res.message };
      }
      count += 1;
    }
    await refreshFeeConfig();
    return { count };
  },
  /** Chairman decides; the server refuses the recommender and anyone who is not the Chairman. */
  async decideDiscount(id: string, status: "Approved" | "Rejected"): Promise<string | null> {
    const res = await decideConcessionFn({ data: { id, decision: status } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  /** Saves the fee settings on the server. The SMS API key is never sent here. */
  async saveSettings(patch: Partial<FeeSettings>): Promise<string | null> {
    const res = await saveFeeSettingsFn({ data: patch }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
  async removeDiscount(id: string): Promise<string | null> {
    const res = await removeConcessionFn({ data: { id } }).catch(serverBusy);
    if (!res.ok) return res.message;
    await refreshFeeConfig();
    return null;
  },
};

export const __resetFees = store.reset;

type CollectMode = "Cash" | "Bank" | "bKash" | "Nagad" | "Other";

/**
 * Replace the browser copy of fee charges and receipts with the server's. The server is the source of
 * truth; this only caches it for the screens. Local-only rows from before the server was used are dropped.
 */
export type FeeSync = { loading: boolean; error: string | null };
let feeSync: FeeSync = { loading: false, error: null };
const feeSyncListeners = new Set<() => void>();
const setFeeSync = (next: FeeSync) => {
  feeSync = next;
  feeSyncListeners.forEach((l) => l());
};
/** Loading and error state of the last server refresh. Read with useSyncExternalStore. */
export const subscribeFeeSync = (listener: () => void) => {
  feeSyncListeners.add(listener);
  return () => feeSyncListeners.delete(listener);
};
export const getFeeSync = () => feeSync;

/**
 * Forgets the fee records cached in this browser (memory and localStorage). Called on sign-in and
 * sign-out, so the next person never sees what the last one loaded. The server keeps the records.
 */
export function clearFeeCache() {
  login++;
  store.reset();
  setFeeSync({ loading: false, error: null });
}

/**
 * Reloads fee types, settings, charges and receipts from the server. On any failure the cached copy
 * is left alone and the problem is returned and kept in getFeeSync(), so no screen silently shows old data.
 */
export async function refreshFees(): Promise<string | null> {
  const asked = login;
  setFeeSync({ loading: true, error: null });
  const configError = await refreshFeeConfig();
  const res = await loadFeeStateFn().catch(() => null);
  if (asked !== login) return FEE_SYNC_FAILED;
  const error = configError ?? (!res ? FEE_SYNC_FAILED : !res.ok ? res.message : null);
  if (error || !res || !res.ok) {
    setFeeSync({ loading: false, error: error ?? FEE_SYNC_FAILED });
    return error ?? FEE_SYNC_FAILED;
  }
  store.set((s) => ({
    ...s,
    invoices: res.charges.map((c) => ({ ...c })),
    payments: res.receipts.map((r): Payment => ({
      id: r.id,
      receiptNo: r.receiptNo,
      studentId: r.studentId,
      date: r.day,
      mode: r.mode,
      reference: r.reference,
      lines: r.lines,
      total: r.total,
      collectedBy: r.collectedByName,
      collectedById: r.collectedBy,
      decidedBy: r.decidedBy ?? undefined,
      status: r.status,
      note: r.note,
    })),
  }));
  setFeeSync({ loading: false, error: null });
  return null;
}
