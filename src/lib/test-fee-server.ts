// In-memory stand-in for the fee server functions, used by browser-store tests through vi.mock.
// It keeps the one rule the store depends on (one active fee per student, type and month) and hands
// out ids. The real rules are tested against PostgreSQL in the finance-fees server tests.
import type { ChargeInput } from "./finance-fees.server";

export function feeServerMock() {
  const byKey = new Map<string, Record<string, unknown>>();
  let seq = 0;
  return {
    addChargesFn: async ({ data }: { data: { items: ChargeInput[] } }) => {
      const rows = data.items.map((item) => {
        const key = `${item.studentId}|${item.month}|${item.typeName}`;
        const known = byKey.get(key);
        if (known) return { ...known, inserted: false };
        const row = {
          ...item,
          id: `IN-${++seq}`,
          createdOn: new Date().toISOString().slice(0, 10),
          inserted: true,
        };
        byKey.set(key, row);
        return row;
      });
      return { ok: true as const, rows };
    },
    collectFeeFn: async () => {
      const n = ++seq;
      return {
        ok: true as const,
        id: `FR-${n}`,
        receiptNo: `RCT-2026-${String(n).padStart(4, "0")}`,
      };
    },
    decideFeeReceiptFn: async () => ({ ok: true as const }),
    loadFeeStateFn: async () => ({ ok: true as const, charges: [], receipts: [] }),
  };
}
