// Turns what the server returns into the shape the canteen screens already use. Nothing here is
// written to browser storage.
import type { CanteenState } from "./canteen-store";
import type { guardianCanteen, loadCanteen } from "./canteen.server";

export type CanteenData = Extract<Awaited<ReturnType<typeof loadCanteen>>, { ok: true }>;
export type Customer = CanteenData["customers"][number];

/** The counter customer with this ID, as the server knows them. Case does not matter. */
export function customerOf(customers: Customer[], id: string): Customer | null {
  const key = id.trim().toLowerCase();
  return customers.find((x) => x.id.toLowerCase() === key) ?? null;
}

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

export function canteenView(data: CanteenData): CanteenState {
  const student = (id: string | null) => (id ? { studentId: id } : {});
  return {
    seq: 0,
    shifts: data.shifts
      .map((x) => ({
        id: x.id,
        byId: x.cashierId,
        opening: x.opening,
        openedAt: x.openedAt,
        ...(x.closedAt
          ? {
              closedAt: x.closedAt,
              counted: x.counted ?? 0,
              expected: x.expected ?? 0,
              difference: x.difference ?? 0,
              note: x.note,
            }
          : {}),
        ...(x.settlementRef ? { financeRef: x.settlementRef } : {}),
        settlementStatus: x.settlementStatus as NonNullable<
          CanteenState["shifts"][number]["settlementStatus"]
        >,
      }))
      .reverse(),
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
        shiftId: e.shiftId ?? "",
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
        shiftId: x.shiftId ?? "",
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
          ? { decidedBy: r.decidedBy, date: r.decidedAt, shiftId: r.shiftId ?? undefined }
          : {}),
      }))
      .reverse(),
  };
}

export type GuardianCanteen = Awaited<ReturnType<typeof guardianCanteen>>;

/** The signed-in student's wallet and purchases in the shape the history tables use, newest first. */
export function guardianCanteenView(
  data: GuardianCanteen,
): Pick<CanteenState, "entries" | "sales"> {
  const own = { personId: data.studentId, studentId: data.studentId, byId: "", shiftId: "" };
  return {
    entries: data.entries
      .map((e) => ({
        id: e.id,
        kind: e.kind as CanteenState["entries"][number]["kind"],
        amount: e.amount,
        ref: e.ref,
        date: e.at,
        ...own,
      }))
      .reverse(),
    sales: data.sales
      .map((x) => ({
        id: x.id,
        date: x.at,
        mode: x.mode as CanteenState["sales"][number]["mode"],
        total: x.total,
        tendered: x.total,
        change: 0,
        refunded: x.refunded,
        lines: x.lines.map((l) => ({ ...l, cost: 0 })),
        ...own,
      }))
      .reverse(),
  };
}
