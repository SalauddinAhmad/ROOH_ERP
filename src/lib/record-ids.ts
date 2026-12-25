// Running numbers such as IN-0101 or PO-0102, shared by every store that keeps a `seq` counter.
import type { BrowserStore } from "./browser-store";

interface Numbered {
  seq: number;
}
type ListKey<S> = { [K in keyof S]: S[K] extends { id: string }[] ? K : never }[keyof S];

const formatId = (prefix: string, n: number) => `${prefix}-${String(n).padStart(4, "0")}`;
const numberOf = (id: string) => Number(/-(\d+)$/.exec(id)?.[1] ?? 0);

/**
 * Returns `nextId(prefix)`. It saves the counter itself, so take the ID before calling `store.set`:
 * inside the updater the outer save would put the old counter back and the ID would be used twice.
 */
export function createIdMaker<S extends Numbered>(store: Pick<BrowserStore<S>, "get" | "set">) {
  return (prefix: string): string => {
    const n = store.get().seq + 1;
    store.set((s) => ({ ...s, seq: n }));
    return formatId(prefix, n);
  };
}

/**
 * Gives a new ID to records that an earlier version saved under an ID already in use, and moves the
 * counter past every number used. The first record keeps the ID: that is the one a lookup finds.
 */
export function repairIds<S extends Numbered>(state: S, lists: readonly ListKey<S>[]): S {
  const rowsOf = (key: ListKey<S>) => state[key] as { id: string }[];
  let seq = Math.max(state.seq, ...lists.flatMap((key) => rowsOf(key).map((r) => numberOf(r.id))));
  const repaired = { ...state };
  for (const key of lists) {
    const used = new Set<string>();
    const rows = rowsOf(key).map((row) => {
      const id = used.has(row.id) ? formatId(row.id.replace(/-\d+$/, ""), ++seq) : row.id;
      used.add(id);
      return id === row.id ? row : { ...row, id };
    });
    repaired[key] = rows as S[ListKey<S>];
  }
  return { ...repaired, seq };
}
