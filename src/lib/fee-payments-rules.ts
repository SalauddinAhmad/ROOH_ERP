// Pure fee rules for the server: invoice balances, discounts, collections and their approval. No
// database here, so these are tested directly. They mirror fee-store.ts (discountOn, balanceOf,
// collect, paymentDecisionCheck, decidePayment, recommendDiscount, decideDiscount) and must stay in
// step with it until the browser switches over.
import { isDateLocked } from "./finance-controls-rules";
import { round2 } from "./finance-ledger-rules";

const PERIOD_CLOSED = "This accounting period is closed";
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface InvoiceFacts {
  id: string;
  studentId: string;
  month: string;
  typeName: string;
  amount: number;
  createdOn: string;
}

export interface DiscountFacts {
  studentId: string;
  applicableFor: string;
  mode: "%" | "Fixed";
  value: number;
  status: "Pending" | "Approved" | "Rejected";
  createdOn: string;
  decidedOn: string | null;
}

/** Discount on one invoice from approved aid for the same fee type. Only bills made on or after the
 *  day the discount was approved get it; older bills keep their amount. */
export function discountOn(inv: InvoiceFacts, discounts: DiscountFacts[]): number {
  return round2(
    discounts
      .filter(
        (d) =>
          d.status === "Approved" &&
          d.studentId === inv.studentId &&
          d.applicableFor === inv.typeName &&
          inv.createdOn >= (d.decidedOn ?? d.createdOn),
      )
      .reduce(
        (a, d) => a + (d.mode === "%" ? Math.round((inv.amount * d.value) / 100) : d.value),
        0,
      ),
  );
}

/** Amount payable after discount, never below zero. */
export const netOf = (inv: InvoiceFacts, discounts: DiscountFacts[]) =>
  Math.max(0, round2(inv.amount - discountOn(inv, discounts)));

/** What may still be collected: net less approved money and less money waiting for approval. */
export const collectibleOf = (net: number, approvedPaid: number, pendingPaid: number) =>
  Math.max(0, round2(net - approvedPaid - pendingPaid));

/** What is still owed once approved money is counted. Pending collections do not reduce it. */
export const dueOf = (net: number, approvedPaid: number) => Math.max(0, round2(net - approvedPaid));

/** Where a payment's money lands in the ledger. Same mapping as the browser's accountOfMode. */
export const feeAccountOf = (mode: string): "Cash" | "Bank" | "Other" =>
  mode === "Cash" ? "Cash" : mode === "Bank" ? "Bank" : "Other";

/** Why a collection cannot be recorded (null when it can). `available` is null for an unknown line. */
export function collectProblem(input: {
  day: string;
  today: string;
  latestClosedMonth: string | null;
  lines: { amount: number; available: number | null }[];
}): string | null {
  if (!DAY_RE.test(input.day) || input.day > input.today)
    return "Choose a valid date, not in the future";
  if (isDateLocked(input.day, input.latestClosedMonth)) return PERIOD_CLOSED;
  if (input.lines.some((l) => !Number.isFinite(l.amount) || l.amount < 0))
    return "Enter valid collection amounts";
  const used = input.lines.filter((l) => l.amount > 0);
  if (!used.length) return "Enter an amount to collect";
  if (used.some((l) => l.available === null)) return "Unknown fee line";
  if (used.some((l) => l.amount > (l.available ?? 0)))
    return "A fee line exceeds the available due after pending collections";
  return null;
}

/** Why a collection cannot be approved or rejected by this person now (null when it can). */
export function decidePaymentProblem(input: {
  status: string;
  actorId: string;
  collectorId: string;
  approvalDenied: string | null;
  closed: boolean;
  approving: boolean;
  lines: { amount: number; due: number | null }[];
}): string | null {
  if (input.status !== "Pending") return "This payment is already decided or missing";
  if (input.approvalDenied) return input.approvalDenied;
  if (input.closed) return PERIOD_CLOSED;
  if (input.collectorId === input.actorId) return "Another approver must decide your collection";
  if (input.approving)
    for (const l of input.lines)
      if (l.due === null || l.amount > l.due)
        return "Collection exceeds the current approved balance; review this payment";
  return null;
}

/** Whether a forwarded fee is skipped: zero amount, or a closed month. Mirrors the browser's forward. */
export const invoiceSkipped = (amount: number, month: string, latestClosedMonth: string | null) =>
  !(amount > 0) || isDateLocked(`${month}-01`, latestClosedMonth);

/** Why an invoice cannot be voided (null when it can). */
export function voidInvoiceProblem(input: {
  month: string;
  latestClosedMonth: string | null;
  collectedNotRejected: number;
}): string | null {
  if (isDateLocked(`${input.month}-01`, input.latestClosedMonth)) return PERIOD_CLOSED;
  if (input.collectedNotRejected > 0) return "Money was already collected against this fee";
  return null;
}

/** Why a discount recommendation cannot be recorded (null when it can). */
export function recommendDiscountProblem(input: {
  reason: string;
  value: number;
  mode: "%" | "Fixed";
}): string | null {
  if (!input.reason.trim()) return "A recommendation reason is required";
  if (
    !Number.isFinite(input.value) ||
    input.value <= 0 ||
    (input.mode === "%" && input.value > 100)
  )
    return "Enter a valid discount amount";
  return null;
}

/** Only the Chairman decides, and never the person who recommended (null when allowed). */
export function decideDiscountProblem(input: {
  isChairman: boolean;
  status: string;
  recommenderId: string | null;
  actorId: string;
}): string | null {
  if (!input.isChairman) return "Only the Chairman may decide this recommendation";
  if (input.status !== "Pending") return "This recommendation is already decided";
  if (input.recommenderId === input.actorId)
    return "Another approver must decide your recommendation";
  return null;
}
