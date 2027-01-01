// Server functions for ledger balances and reconciliations. Each call passes requireStaff(), so a
// missing session or permission is refused on the server before any data is read or written.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const LEDGER_ACCOUNT = z.enum(["Cash", "Bank", "Other"]);

export const getAccountBalanceFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.reports")])
  .inputValidator((d: unknown) =>
    z.object({ account: LEDGER_ACCOUNT, upTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { accountBalance } = await import("./finance-ledger.server");
    return { balance: await accountBalance(data.account, data.upTo) };
  });

export const saveReconciliationFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.close")])
  .inputValidator((d: unknown) =>
    z
      .object({
        account: LEDGER_ACCOUNT,
        day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        statement: z.number(),
        adjustment: z.number(),
        note: z.string().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveReconciliation } = await import("./finance-ledger.server");
    const id = `RC-${crypto.randomUUID()}`;
    return saveReconciliation(data, context.staff, id);
  });

/** The cash book: every approved ledger row, read from the server on each open. */
export const loadCashBookFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.finance")])
  .handler(async () => {
    const { listCashBook } = await import("./finance-ledger.server");
    return { rows: await listCashBook() };
  });

/** Book balance of one account on one day, and the saved reconciliations, for the reconciliation screen. */
export const loadReconciliationViewFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.close")])
  .inputValidator((d: unknown) =>
    z
      .object({
        account: LEDGER_ACCOUNT,
        day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { accountBalance, listReconciliations } = await import("./finance-ledger.server");
    return {
      book: await accountBalance(data.account, data.day),
      history: await listReconciliations(),
    };
  });
