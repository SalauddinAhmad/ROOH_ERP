// Server-only: reads the finance state the browser needs (petty cash, bills, karz, budgets and opening
// balances). Read-only. Money is returned as plain numbers for display; the server already did the maths
// when it wrote each row, and every write still goes through its own locked server function.
import { asc, eq } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  bills,
  budgets,
  financeLedger,
  karzApprovals,
  karzLoans,
  karzRepayments,
  pettyAdvances,
  pettyLines,
} from "./db/schema";
import type {
  WireAccount,
  WireBill,
  WireBudget,
  WireBudgetLine,
  WireFinanceState,
  WireKarz,
  WirePetty,
} from "./finance-state-sync";

const ACCOUNTS: WireAccount[] = ["Cash", "Bank", "Other"];
const KARZ_STEPS = ["HR", "Manager", "Super Admin"] as const;

export async function loadFinanceState(): Promise<WireFinanceState> {
  const { db } = getDb();
  const [advances, lines, billRows, loans, approvals, repayments, budgetRows, openings] =
    await Promise.all([
      db.select().from(pettyAdvances).orderBy(asc(pettyAdvances.day), asc(pettyAdvances.id)),
      db.select().from(pettyLines).orderBy(asc(pettyLines.id)),
      db.select().from(bills).orderBy(asc(bills.day), asc(bills.id)),
      db.select().from(karzLoans).orderBy(asc(karzLoans.day), asc(karzLoans.id)),
      db.select().from(karzApprovals).orderBy(asc(karzApprovals.id)),
      db.select().from(karzRepayments).orderBy(asc(karzRepayments.id)),
      db.select().from(budgets).orderBy(asc(budgets.day), asc(budgets.id)),
      db.select().from(financeLedger).where(eq(financeLedger.sourceType, "opening")),
    ]);

  const petty: WirePetty[] = advances.map((a) => ({
    id: a.id,
    empId: a.empId,
    date: a.day,
    assigned: Number(a.assigned),
    lines: lines
      .filter((l) => l.advanceId === a.id)
      .map((l) => ({ date: l.day, description: l.description, amount: Number(l.amount) })),
    settled: a.status === "Settled",
    settledOn: a.settledOn ?? undefined,
    byId: a.byId,
  }));

  const bill: WireBill[] = billRows.map((b) => ({
    id: b.id,
    poNo: b.poNo,
    supplier: b.supplier,
    contact: b.contact,
    billNo: b.billNo,
    date: b.day,
    amount: Number(b.amount),
    notes: b.notes,
    head: b.head,
    summary: b.summary,
    file:
      b.fileName && b.fileSize !== null && b.fileType
        ? { name: b.fileName, size: b.fileSize, type: b.fileType }
        : undefined,
    status: b.status === "Paid" ? "Paid" : "Unpaid",
    paidFrom: (b.paidFrom as WireAccount | null) ?? undefined,
    paidOn: b.paidOn ?? undefined,
    byId: b.byId,
  }));

  const karz: WireKarz[] = loans.map((l) => {
    const mine = approvals.filter((a) => a.loanId === l.id);
    const approvalOf = (step: (typeof KARZ_STEPS)[number]) => {
      const row = mine.find((a) => a.step === step);
      return row ? (row.decision as "Approved" | "Rejected") : "Pending";
    };
    const signedBy: Partial<Record<(typeof KARZ_STEPS)[number], string>> = {};
    for (const a of mine) signedBy[a.step as (typeof KARZ_STEPS)[number]] = a.byId;
    const disbursed =
      l.disbursedOn && l.disbursedFrom
        ? { date: l.disbursedOn, account: l.disbursedFrom as WireAccount }
        : undefined;
    return {
      id: l.id,
      empId: l.empId,
      designation: l.designation,
      date: l.day,
      reason: l.reason,
      amount: Number(l.amount),
      months: l.months,
      monthly: Number(l.monthly),
      approvals: {
        HR: approvalOf("HR"),
        Manager: approvalOf("Manager"),
        "Super Admin": approvalOf("Super Admin"),
      },
      signedBy,
      disbursed,
      repayments: repayments
        .filter((r) => r.loanId === l.id)
        .map((r) => ({ date: r.day, amount: Number(r.amount) })),
      session: l.session,
    };
  });

  const budget: WireBudget[] = budgetRows.map((b) => ({
    id: b.id,
    program: b.program,
    guests: b.guests,
    campus: b.campus,
    date: b.day,
    lines: (b.lines as WireBudgetLine[]) ?? [],
    status: b.status as WireBudget["status"],
    byId: b.byId,
    decidedBy: b.decidedBy ?? undefined,
  }));

  const opening: Record<WireAccount, number> = { Cash: 0, Bank: 0, Other: 0 };
  for (const o of openings) {
    const account = o.account as WireAccount;
    if (ACCOUNTS.includes(account)) opening[account] += Number(o.amount);
  }

  return { opening, petty, bills: bill, karz, budgets: budget };
}
