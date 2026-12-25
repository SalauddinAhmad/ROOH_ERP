import { vi } from "vitest";

/**
 * Tests only: gives the stores an empty in-memory browser storage. Call it in `beforeEach`, then
 * `await import("./x-store")` inside the test, so that every test starts from the demo data.
 */
export function freshStorage(): Map<string, string> {
  const memory = new Map<string, string>();
  Object.assign(globalThis, {
    window: globalThis,
    localStorage: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
    },
  });
  vi.resetModules();
  return memory;
}

/** Closes January 2020 in accounts: every account is reconciled first, as the rules ask. */
export async function closeJanuary2020(): Promise<void> {
  const { ACCOUNTS, balanceOfAccount, finance } = await import("./finance-store");
  const byId = "EMP-000";
  for (const account of ACCOUNTS)
    finance.reconcile({
      account,
      date: "2020-01-31",
      statement: balanceOfAccount(account, "2020-01-31"),
      adjustment: 0,
      note: "Statement",
      byId,
    });
  const closed = finance.closeMonth("2020-01", byId);
  if (!closed.ok) throw new Error(closed.error);
}
