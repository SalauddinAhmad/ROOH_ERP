// Turns what the server returns into the shape the canteen screens already use. Cash shifts are still
// kept in the browser, so each server sale, top-up and refund is placed in the shift of the person who
// handled it, by time. Nothing here is written to browser storage.
import { shiftTotals, type CanteenState, type Shift } from "./canteen-store";
import type { loadCanteen } from "./canteen.server";

export type CanteenData = Extract<Awaited<ReturnType<typeof loadCanteen>>, { ok: true }>;

/** A shift's start is stamped just before its first sale; this absorbs the clock-reading delay. */
const SLACK_MS = 5_000;
const MENU_PHOTOS: Record<string, number> = {
  "chicken sandwich": 0,
  "chicken rice bowl": 1,
  "vegetable samosa": 2,
  "drinking water": 3,
};

function photoOf(name: string): number {
  const known = MENU_PHOTOS[name.toLowerCase()];
  return known ?? [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 4;
}

/**
 * @param offsetMs server clock minus this browser's clock, so browser-stamped shift times can be
 * compared with server-stamped transaction times.
 */
export function canteenView(data: CanteenData, shifts: Shift[], offsetMs: number): CanteenState {
  const shiftOf = (byId: string, at: string): string => {
    const t = Date.parse(at) - offsetMs;
    const hit = shifts.find(
      (x) =>
        x.byId === byId &&
        t >= Date.parse(x.openedAt) - SLACK_MS &&
        (!x.closedAt || t <= Date.parse(x.closedAt)),
    );
    return hit?.id ?? "";
  };
  const student = (id: string | null) => (id ? { studentId: id } : {});
  return {
    seq: 0,
    shifts,
    items: data.items.map((i) => ({ ...i, image: photoOf(i.name) })),
    moves: data.moves
      .map((m) => ({
        id: m.id,
        itemId: m.itemId,
        qty: m.qty,
        kind: m.kind as CanteenState["moves"][number]["kind"],
        ref: m.ref,
        byId: m.byId,
        date: m.at,
      }))
      .reverse(),
    wallets: data.wallets.map((w) => ({
      personId: w.personId,
      ...student(w.studentId),
      frozen: w.frozen,
      dailyLimit: w.dailyLimit,
      blockedItems: w.blockedItems,
    })),
    entries: data.entries
      .map((e) => ({
        id: e.id,
        personId: e.personId,
        kind: e.kind as CanteenState["entries"][number]["kind"],
        amount: e.amount,
        ref: e.ref,
        byId: e.byId,
        date: e.at,
        shiftId: shiftOf(e.byId, e.at),
      }))
      .reverse(),
    sales: data.sales
      .map((x) => ({
        id: x.id,
        date: x.at,
        personId: x.personId,
        ...student(x.studentId),
        mode: x.mode as CanteenState["sales"][number]["mode"],
        lines: x.lines,
        total: x.total,
        tendered: x.tendered,
        change: x.change,
        refunded: x.refunded,
        byId: x.byId,
        shiftId: shiftOf(x.byId, x.at),
      }))
      .reverse(),
    refunds: data.refunds
      .map((r) => ({
        id: r.id,
        saleId: r.saleId,
        reason: r.reason,
        restock: r.restock,
        byId: r.requestedBy,
        status: r.status as CanteenState["refunds"][number]["status"],
        ...(r.decidedBy && r.decidedAt
          ? {
              decidedBy: r.decidedBy,
              date: r.decidedAt,
              shiftId: shiftOf(r.decidedBy, r.decidedAt),
            }
          : {}),
      }))
      .reverse(),
  };
}

/** Why this person cannot pay out an approved refund from their drawer (null when they can). */
export function refundDrawerProblem(s: CanteenState, saleId: string, byId: string): string | null {
  const shift = s.shifts.find((x) => x.byId === byId && !x.closedAt);
  if (!shift) return "Open your shift to process a refund";
  const sale = s.sales.find((x) => x.id === saleId);
  if (!sale) return "Sale not found";
  if (sale.mode === "Cash" && shiftTotals(shift, s).expected < sale.total)
    return "Not enough cash in the refund shift";
  return null;
}
