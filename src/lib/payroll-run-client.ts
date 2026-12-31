// Browser side of the salary sheet workflow. The server decides first (payroll-run.server.ts); only
// after it says ok is the same change written to the browser cache in payroll-store.ts, so the cache
// never shows an approval the server did not record.
import { decidePayRunFn, submitPayRunFn } from "./payroll-run.functions";
import { payroll, type PayRow } from "./payroll-store";

/** HR sends the month's sheet to the Managing Director. Returns an error message, or null when saved. */
export async function sendSalarySheet(
  month: string,
  rows: PayRow[],
  byId: string,
): Promise<string | null> {
  const res = await submitPayRunFn({ data: { month, rows } });
  if (!res.ok) return res.message;
  // The server has the sheet now; the cache follows. A local refusal means this browser was out of date.
  payroll.submitRun(month, byId);
  return null;
}

/** The Managing Director approves (final) or returns the sheet to HR with a reason. */
export async function decideSalarySheet(
  month: string,
  decision: "Approve" | "Return",
  reason: string,
  byId: string,
): Promise<string | null> {
  const res = await decidePayRunFn({ data: { month, decision, reason } });
  if (!res.ok) return res.message;
  if (decision === "Approve") payroll.approveRun(month, byId);
  else payroll.returnRun(month, reason, byId);
  return null;
}
