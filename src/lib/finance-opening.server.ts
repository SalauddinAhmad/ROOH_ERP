// Server-only: an account's opening balance. It is one insert-only finance_ledger row (sourceType
// "opening"), so balances, reconciliation and month close read it like any other posting. The rule is in
// finance-opening-rules.ts. Callers must already be signed in (see finance-opening.functions.ts).
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, financeLedger } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { getLatestClosedMonth } from "./finance-controls.server";
import { round2, type LedgerAccount } from "./finance-ledger-rules";
import { openingProblem } from "./finance-opening-rules";

export type OpeningResult = { ok: true } | { ok: false; message: string };

export async function setOpeningBalance(
  input: { account: LedgerAccount; amount: number; asOf: string },
  actor: StaffIdentity,
): Promise<OpeningResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // One opening per account, even if two Chairman sessions submit at once.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`opening:${input.account}`}))`);
    const [existing] = await tx
      .select({ id: financeLedger.id })
      .from(financeLedger)
      .where(and(eq(financeLedger.account, input.account), eq(financeLedger.sourceType, "opening")))
      .limit(1);
    const [first] = await tx
      .select({ day: sql<string | null>`min(${financeLedger.day})::text` })
      .from(financeLedger)
      .where(eq(financeLedger.account, input.account));
    const problem = openingProblem({
      account: input.account,
      amount: input.amount,
      asOf: input.asOf,
      isChairman: actor.role === "super_admin",
      alreadySet: Boolean(existing),
      firstActivityDay: first?.day ?? null,
      latestClosedMonth: await getLatestClosedMonth(tx),
    });
    if (problem) return { ok: false as const, message: problem };

    const amount = round2(input.amount);
    await tx.insert(financeLedger).values({
      day: input.asOf,
      account: input.account,
      head: "Opening balance",
      direction: "in",
      amount: String(amount),
      sourceType: "opening",
      sourceId: input.account,
      postedBy: actor.employeeId,
      approvedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.opening_set",
      entity: "finance_ledger",
      entityId: input.account,
      details: { account: input.account, amount, asOf: input.asOf },
    });
    return { ok: true as const };
  });
}
