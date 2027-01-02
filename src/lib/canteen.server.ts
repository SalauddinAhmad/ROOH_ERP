// Server-only: canteen wallet and stock (Batch 2). Sales, top-ups, wallet controls, stock moves and
// refunds each run in one transaction. The rows they change are locked first (SELECT ... FOR UPDATE),
// so two clicks or two tills cannot both spend the same wallet or the last item. Every write takes an
// advisory lock on its idempotency key, so a double click or a retry returns the first result and
// never creates a second sale, top-up, receipt or refund. Callers must already be signed in
// (canteen.functions.ts). Maker ≠ checker is enforced here and by a database CHECK.
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  canteenItems,
  canteenRefunds,
  canteenSaleLines,
  canteenSales,
  canteenShifts,
  canteenStockMoves,
  canteenWalletEntries,
  canteenWallets,
  closedPeriods,
  employees,
  financeSettings,
  moneyEntries,
  students,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf, type Permission } from "./hr-store";
import { approvalProblem } from "./finance-controls-rules";
import { today } from "./dates";
import {
  blockedItemProblem,
  cartProblem,
  cashAmountProblem,
  dailyLimitProblem,
  drawerTotals,
  settlementProblem,
  menuItemProblem,
  money,
  refundDecisionProblem,
  stockDelta,
  topUpProblem,
  walletProblem,
  type MenuItemInput,
  type StockKind,
} from "./canteen-rules";

export type CanteenResult =
  { ok: true; id?: string; replayed?: boolean } | { ok: false; message: string };

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["db"]["transaction"]>[0]>[0];
type Cart = { itemId: string; qty: number }[];
const fail = (message: string): CanteenResult => ({ ok: false, message });
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const num = (v: string | number) => Number(v);

/** The actor must be active, have module.canteen and the specific permission (from the server role table). */
async function loadActor(tx: Tx, identity: StaffIdentity, permission: Permission) {
  const [row] = await tx
    .select({ role: employees.role, loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, identity.employeeId));
  if (!row || !row.loginActive) return null;
  const perms = serverPermsOf(row.role);
  if (!perms.includes("module.canteen") || !perms.includes(permission)) return null;
  return { employeeId: identity.employeeId, role: row.role, perms };
}

/** Serialises every request that carries the same idempotency key. */
async function lockKey(tx: Tx, scope: string, key: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${scope}:${key}`}))`);
}

async function periodClosed(tx: Tx, day: string): Promise<boolean> {
  const [row] = await tx
    .select({ month: closedPeriods.month })
    .from(closedPeriods)
    .where(eq(closedPeriods.month, day.slice(0, 7)));
  return Boolean(row);
}

/** Student ID (active students) or Employee ID (active logins). Case-insensitive, as issued. */
async function resolvePerson(tx: Tx, id: string) {
  const key = id.trim();
  if (!key) return null;
  const [s] = await tx
    .select({ studentId: students.studentId })
    .from(students)
    .where(
      and(
        sql`lower(${students.studentId}) = lower(${key})`,
        sql`lower(${students.status}) = 'active'`,
      ),
    );
  if (s) return { personId: s.studentId, studentId: s.studentId as string | null };
  const [e] = await tx
    .select({ id: employees.employeeId })
    .from(employees)
    .where(
      and(sql`lower(${employees.employeeId}) = lower(${key})`, eq(employees.loginActive, true)),
    );
  return e ? { personId: e.id, studentId: null } : null;
}

/** Creates the wallet if needed, then locks it. Every balance change goes through this lock. */
async function lockWallet(tx: Tx, personId: string, studentId: string | null) {
  await tx
    .insert(canteenWallets)
    .values({ personId, studentId })
    .onConflictDoNothing({ target: canteenWallets.personId });
  const [w] = await tx
    .select()
    .from(canteenWallets)
    .where(eq(canteenWallets.personId, personId))
    .for("update");
  if (!w) throw new Error("wallet row missing after insert");
  return w;
}

/**
 * The actor's open shift, locked until the transaction ends, so a sale, top-up or refund cannot slip
 * in while the shift is being closed. Always taken before item and wallet locks.
 */
async function lockOpenShift(tx: Tx, employeeId: string) {
  const [shift] = await tx
    .select()
    .from(canteenShifts)
    .where(and(eq(canteenShifts.cashierId, employeeId), isNull(canteenShifts.closedAt)))
    .for("update");
  return shift ?? null;
}

/** Cash in and out of one shift, from the rows the server wrote against it. */
async function shiftMoney(tx: Tx, shift: { id: string; opening: string }) {
  const [sales] = await tx
    .select({ n: sql<string>`coalesce(sum(${canteenSales.total}), 0)` })
    .from(canteenSales)
    .where(and(eq(canteenSales.shiftId, shift.id), eq(canteenSales.mode, "Cash")));
  const [recharges] = await tx
    .select({ n: sql<string>`coalesce(sum(${canteenWalletEntries.amount}), 0)` })
    .from(canteenWalletEntries)
    .where(
      and(eq(canteenWalletEntries.shiftId, shift.id), eq(canteenWalletEntries.kind, "Recharge")),
    );
  const [refunds] = await tx
    .select({ n: sql<string>`coalesce(sum(${canteenSales.total}), 0)` })
    .from(canteenRefunds)
    .innerJoin(canteenSales, eq(canteenSales.id, canteenRefunds.saleId))
    .where(
      and(
        eq(canteenRefunds.shiftId, shift.id),
        eq(canteenRefunds.status, "Approved"),
        eq(canteenSales.mode, "Cash"),
      ),
    );
  return drawerTotals({
    opening: num(shift.opening),
    cashSales: num(sales?.n ?? 0),
    recharges: num(recharges?.n ?? 0),
    refunds: num(refunds?.n ?? 0),
  });
}

async function audit(
  tx: Tx,
  actorId: string,
  action: string,
  entity: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx.insert(auditLog).values({ actorId, action, entity, entityId, details });
}

/** Adds a top-up to a person's wallet. A repeat of the same key returns the first receipt. */
export async function recordTopUp(
  input: { personId: string; amount: number; reference: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.topup");
    if (!actor) return fail("You do not have permission for this canteen action");
    if (await periodClosed(tx, today())) return fail("This accounting period is closed");
    const key = `topup:${input.idempotencyKey}`;
    await lockKey(tx, "canteen", key);
    const [prior] = await tx
      .select({
        id: canteenWalletEntries.id,
        personId: canteenWalletEntries.personId,
        amount: canteenWalletEntries.amount,
      })
      .from(canteenWalletEntries)
      .where(eq(canteenWalletEntries.idempotencyKey, key));
    if (prior) {
      if (prior.personId !== input.personId || num(prior.amount) !== money(input.amount))
        return fail("This request key was already used for a different top-up");
      return { ok: true, id: prior.id, replayed: true };
    }
    const problem = topUpProblem(input.amount, input.reference);
    if (problem) return fail(problem);
    const person = await resolvePerson(tx, input.personId);
    if (!person) return fail("Student / Employee ID was not found");
    // Maker ≠ checker: nobody credits their own wallet; a colleague takes the cash and records it.
    if (person.personId === actor.employeeId)
      return fail("Another person must top up your own wallet");
    // The same reference typed in two places queues here, so the second one gets the message below.
    await lockKey(tx, "canteen-ref", input.reference.trim().toLowerCase());
    const [dup] = await tx
      .select({ id: canteenWalletEntries.id })
      .from(canteenWalletEntries)
      .where(
        and(
          eq(canteenWalletEntries.kind, "Recharge"),
          sql`lower(${canteenWalletEntries.ref}) = lower(${input.reference.trim()})`,
        ),
      );
    if (dup) return fail("This recharge reference is already recorded");
    const shift = await lockOpenShift(tx, actor.employeeId);
    if (!shift) return fail("Open your cash shift first");
    await lockWallet(tx, person.personId, person.studentId);
    const id = newId("TOPUP");
    const amount = money(input.amount);
    await tx.insert(canteenWalletEntries).values({
      id,
      personId: person.personId,
      kind: "Recharge",
      amount: amount.toFixed(2),
      ref: input.reference.trim(),
      idempotencyKey: key,
      byId: actor.employeeId,
      shiftId: shift.id,
    });
    await tx
      .update(canteenWallets)
      .set({ balance: sql`${canteenWallets.balance} + ${amount.toFixed(2)}` })
      .where(eq(canteenWallets.personId, person.personId));
    await audit(tx, actor.employeeId, "canteen.topup", "canteen_wallet_entries", id, {
      personId: person.personId,
      amount,
    });
    return { ok: true, id };
  });
}

/** Freezes a wallet, sets a daily limit (0 = none) and blocks menu items for one person. */
export async function setWalletControl(
  input: { personId: string; frozen: boolean; dailyLimit: number; blockedItems: string[] },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.wallet");
    if (!actor) return fail("You do not have permission for this canteen action");
    const person = await resolvePerson(tx, input.personId);
    if (!person) return fail("Student / Employee ID was not found");
    if (!Number.isFinite(input.dailyLimit) || input.dailyLimit < 0 || input.dailyLimit > 10_000_000)
      return fail("Enter a valid daily limit");
    const blocked = [...new Set(input.blockedItems)];
    if (blocked.length) {
      const found = await tx
        .select({ id: canteenItems.id })
        .from(canteenItems)
        .where(inArray(canteenItems.id, blocked));
      if (found.length !== blocked.length)
        return fail("Enter a valid person, limit and menu items");
    }
    await lockWallet(tx, person.personId, person.studentId);
    const limit = money(input.dailyLimit);
    await tx
      .update(canteenWallets)
      .set({ frozen: input.frozen, dailyLimit: limit.toFixed(2), blockedItems: blocked })
      .where(eq(canteenWallets.personId, person.personId));
    await audit(
      tx,
      actor.employeeId,
      "canteen.wallet_control",
      "canteen_wallets",
      person.personId,
      {
        frozen: input.frozen,
        dailyLimit: limit,
        blockedItems: blocked,
      },
    );
    return { ok: true, id: person.personId };
  });
}

/**
 * Sells a cart. Cash sales need no wallet. Wallet sales debit the wallet under lock. Stock is locked
 * per item in a fixed order (by id) so two sales cannot deadlock. The sale key is checked first, so a
 * retry after a lost reply returns the same sale.
 */
export async function checkout(
  input: {
    idempotencyKey: string;
    cart: Cart;
    mode: "Cash" | "Wallet";
    personId: string;
    tendered: number;
  },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.sell");
    if (!actor) return fail("You do not have permission for this canteen action");
    if (await periodClosed(tx, today())) return fail("This accounting period is closed");
    const key = `sale:${input.idempotencyKey}`;
    await lockKey(tx, "canteen", key);
    const [prior] = await tx
      .select({ id: canteenSales.id, personId: canteenSales.personId, mode: canteenSales.mode })
      .from(canteenSales)
      .where(eq(canteenSales.idempotencyKey, key));
    if (prior) {
      if (prior.mode !== input.mode || prior.personId !== input.personId.trim())
        return fail("This request key was already used for a different sale");
      return { ok: true, id: prior.id, replayed: true };
    }
    const problem = cartProblem(input.cart);
    if (problem) return fail(problem);
    const shift = await lockOpenShift(tx, actor.employeeId);
    if (!shift) return fail("Open your cash shift first");
    if (input.mode === "Wallet" && !input.personId.trim())
      return fail("Student / Employee ID was not found");
    const person = input.personId.trim() ? await resolvePerson(tx, input.personId) : null;
    if (input.personId.trim() && !person) return fail("Student / Employee ID was not found");
    const items = await tx
      .select()
      .from(canteenItems)
      .where(
        inArray(
          canteenItems.id,
          input.cart.map((c) => c.itemId),
        ),
      )
      .orderBy(canteenItems.id)
      .for("update");
    const byId = new Map(items.map((i) => [i.id, i]));
    const lines = [];
    for (const c of input.cart) {
      const item = byId.get(c.itemId);
      if (!item || !item.active || c.qty > item.stock)
        return fail("An item is unavailable or has insufficient stock");
      lines.push({
        itemId: item.id,
        name: item.name,
        qty: c.qty,
        price: num(item.price),
        cost: num(item.cost),
      });
    }
    const total = money(lines.reduce((n, l) => n + l.qty * l.price, 0));
    if (!(total > 0)) return fail("Invalid sale total");
    let wallet: Awaited<ReturnType<typeof lockWallet>> | null = null;
    if (person) {
      wallet = await lockWallet(tx, person.personId, person.studentId);
      const blocked = blockedItemProblem(
        (wallet.blockedItems as string[]) ?? [],
        input.cart.map((c) => c.itemId),
      );
      if (blocked) return fail(blocked);
    }
    if (input.mode === "Wallet" && person && wallet) {
      const balance = num(wallet.balance);
      const frozenProblem = walletProblem(balance, total, wallet.frozen);
      if (frozenProblem) return fail(frozenProblem);
      const [spent] = await tx
        .select({ n: sql<string>`coalesce(sum(${canteenSales.total}), 0)` })
        .from(canteenSales)
        .where(
          and(
            eq(canteenSales.personId, person.personId),
            eq(canteenSales.day, today()),
            eq(canteenSales.refunded, false),
          ),
        );
      const limit = dailyLimitProblem(num(spent?.n ?? 0), total, num(wallet.dailyLimit));
      if (limit) return fail(limit);
    }
    if (input.mode === "Cash" && (!Number.isFinite(input.tendered) || input.tendered < total))
      return fail("Cash received must cover the total");

    const saleId = newId("POS");
    const tendered = input.mode === "Cash" ? money(input.tendered) : total;
    await tx.insert(canteenSales).values({
      id: saleId,
      idempotencyKey: key,
      day: today(),
      personId: person?.personId ?? "",
      studentId: person?.studentId ?? null,
      mode: input.mode,
      total: total.toFixed(2),
      tendered: tendered.toFixed(2),
      change: input.mode === "Cash" ? money(tendered - total).toFixed(2) : "0",
      byId: actor.employeeId,
      shiftId: shift.id,
    });
    await tx.insert(canteenSaleLines).values(
      lines.map((l) => ({
        saleId,
        itemId: l.itemId,
        name: l.name,
        qty: l.qty,
        price: l.price.toFixed(2),
        cost: l.cost.toFixed(2),
      })),
    );
    for (const l of lines) {
      await tx
        .update(canteenItems)
        .set({ stock: sql`${canteenItems.stock} - ${l.qty}` })
        .where(eq(canteenItems.id, l.itemId));
      await tx.insert(canteenStockMoves).values({
        id: `${saleId}-${l.itemId}`,
        itemId: l.itemId,
        qty: -l.qty,
        kind: "Sale",
        ref: saleId,
        idempotencyKey: `sale-move:${saleId}:${l.itemId}`,
        byId: actor.employeeId,
      });
    }
    if (input.mode === "Wallet" && person) {
      await tx.insert(canteenWalletEntries).values({
        id: saleId,
        personId: person.personId,
        kind: "Purchase",
        amount: (-total).toFixed(2),
        ref: saleId,
        idempotencyKey: `purchase:${saleId}`,
        byId: actor.employeeId,
        shiftId: shift.id,
      });
      await tx
        .update(canteenWallets)
        .set({ balance: sql`${canteenWallets.balance} - ${total.toFixed(2)}` })
        .where(eq(canteenWallets.personId, person.personId));
    }
    await audit(tx, actor.employeeId, "canteen.sale", "canteen_sales", saleId, {
      mode: input.mode,
      total,
      lines: lines.length,
      personId: person?.personId ?? "",
    });
    return { ok: true, id: saleId };
  });
}

/** Receives, wastes or counts stock. Stock can never go below zero. A repeat key is a no-op. */
export async function recordStockMove(
  input: { itemId: string; kind: StockKind; qty: number; ref: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.stock");
    if (!actor) return fail("You do not have permission for this canteen action");
    const key = `stock:${input.idempotencyKey}`;
    await lockKey(tx, "canteen", key);
    const [prior] = await tx
      .select({ id: canteenStockMoves.id })
      .from(canteenStockMoves)
      .where(eq(canteenStockMoves.idempotencyKey, key));
    if (prior) return { ok: true, id: prior.id, replayed: true };
    if (!input.ref.trim())
      return fail("Select an item, valid whole quantity and store reference / reason");
    const [item] = await tx
      .select()
      .from(canteenItems)
      .where(eq(canteenItems.id, input.itemId))
      .for("update");
    if (!item) return fail("Select an item, valid whole quantity and store reference / reason");
    const change = stockDelta(item.stock, input.kind, input.qty);
    if ("problem" in change) return fail(change.problem);
    const id = newId("STOCK");
    await tx
      .update(canteenItems)
      .set({ stock: sql`${canteenItems.stock} + ${change.delta}` })
      .where(eq(canteenItems.id, item.id));
    await tx.insert(canteenStockMoves).values({
      id,
      itemId: item.id,
      qty: change.delta,
      kind: input.kind,
      ref: input.ref.trim(),
      idempotencyKey: key,
      byId: actor.employeeId,
    });
    await audit(tx, actor.employeeId, "canteen.stock_move", "canteen_stock_moves", id, {
      itemId: item.id,
      kind: input.kind,
      delta: change.delta,
    });
    return { ok: true, id };
  });
}

/** A cashier asks for a refund. One open request per sale; the sale must be in an open period. */
export async function requestRefund(
  input: { saleId: string; reason: string; restock: boolean },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.sell");
    if (!actor) return fail("You do not have permission for this canteen action");
    const [sale] = await tx
      .select()
      .from(canteenSales)
      .where(eq(canteenSales.id, input.saleId))
      .for("update");
    if (!sale || sale.refunded) return fail("Sale already refunded or a request is pending");
    const [open] = await tx
      .select()
      .from(canteenRefunds)
      .where(and(eq(canteenRefunds.saleId, sale.id), sql`${canteenRefunds.status} <> 'Rejected'`));
    // The same person sending the same request again (double click, retry) gets the first one back.
    if (
      open?.status === "Pending" &&
      open.requestedBy === actor.employeeId &&
      open.reason === input.reason.trim() &&
      open.restock === input.restock
    )
      return { ok: true, id: open.id, replayed: true };
    if (open) return fail("Sale already refunded or a request is pending");
    if (await periodClosed(tx, sale.day)) return fail("The sale's accounting period is closed");
    if (!input.reason.trim()) return fail("Refund reason is required");
    const id = newId("REFUND");
    await tx.insert(canteenRefunds).values({
      id,
      saleId: sale.id,
      reason: input.reason.trim(),
      restock: input.restock,
      requestedBy: actor.employeeId,
    });
    await audit(tx, actor.employeeId, "canteen.refund_request", "canteen_refunds", id, {
      saleId: sale.id,
      restock: input.restock,
    });
    return { ok: true, id };
  });
}

/**
 * Another authorised employee approves or rejects. Approval needs finance.approve and the school
 * approval limit. Wallet sales are credited back in the same transaction, and stock is restored
 * only when the request asked for it.
 */
export async function decideRefund(
  input: { refundId: string; decision: "Approve" | "Reject" },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.refund");
    if (!actor) return fail("You do not have permission for this canteen action");
    const [refund] = await tx
      .select()
      .from(canteenRefunds)
      .where(eq(canteenRefunds.id, input.refundId))
      .for("update");
    // The same decider repeating the same decision has nothing left to do: no second credit or restock.
    const wanted = input.decision === "Approve" ? "Approved" : "Rejected";
    if (refund?.status === wanted && refund.decidedBy === actor.employeeId)
      return { ok: true, id: refund.id, replayed: true };
    if (!refund || refund.status !== "Pending") return fail("Refund is no longer pending");
    const [sale] = await tx
      .select()
      .from(canteenSales)
      .where(eq(canteenSales.id, refund.saleId))
      .for("update");
    if (!sale || sale.refunded) return fail("Refund is no longer pending");
    const separation = refundDecisionProblem(refund.requestedBy, sale.byId, actor.employeeId);
    if (separation) return fail(separation);
    if (await periodClosed(tx, sale.day)) return fail("The sale's accounting period is closed");
    const approve = input.decision === "Approve";
    const shift = approve ? await lockOpenShift(tx, actor.employeeId) : null;
    if (approve) {
      const [limit] = await tx.select().from(financeSettings).where(eq(financeSettings.id, 1));
      if (!limit) return fail("The finance approval limit is not set");
      const problem = approvalProblem(
        { role: actor.role, perms: actor.perms },
        num(sale.total),
        num(limit.approvalLimit),
      );
      if (problem) return fail(problem);
      if (!shift) return fail("Open your shift to process a refund");
      if (sale.mode === "Cash" && (await shiftMoney(tx, shift)).expected < num(sale.total))
        return fail("Not enough cash in the refund shift");
    }
    const [decided] = await tx
      .update(canteenRefunds)
      .set({
        status: approve ? "Approved" : "Rejected",
        decidedBy: actor.employeeId,
        decidedAt: new Date(),
        shiftId: shift?.id ?? null,
      })
      .where(and(eq(canteenRefunds.id, refund.id), eq(canteenRefunds.status, "Pending")))
      .returning({ id: canteenRefunds.id });
    if (!decided) return fail("Refund is no longer pending");
    if (approve) {
      await tx
        .update(canteenSales)
        .set({ refunded: true })
        .where(and(eq(canteenSales.id, sale.id), eq(canteenSales.refunded, false)));
      if (refund.restock) {
        const lines = await tx
          .select()
          .from(canteenSaleLines)
          .where(eq(canteenSaleLines.saleId, sale.id))
          .orderBy(canteenSaleLines.itemId);
        for (const l of lines) {
          await tx
            .update(canteenItems)
            .set({ stock: sql`${canteenItems.stock} + ${l.qty}` })
            .where(eq(canteenItems.id, l.itemId));
          await tx.insert(canteenStockMoves).values({
            id: `${refund.id}-${l.itemId}`,
            itemId: l.itemId,
            qty: l.qty,
            kind: "Refund",
            ref: refund.id,
            idempotencyKey: `refund-move:${refund.id}:${l.itemId}`,
            byId: actor.employeeId,
          });
        }
      }
      if (sale.mode === "Wallet" && sale.personId) {
        await lockWallet(tx, sale.personId, sale.studentId);
        await tx.insert(canteenWalletEntries).values({
          id: refund.id,
          personId: sale.personId,
          kind: "Refund",
          amount: sale.total,
          ref: sale.id,
          idempotencyKey: `refund:${refund.id}`,
          byId: actor.employeeId,
          shiftId: shift?.id ?? null,
        });
        await tx
          .update(canteenWallets)
          .set({ balance: sql`${canteenWallets.balance} + ${sale.total}` })
          .where(eq(canteenWallets.personId, sale.personId));
      }
    }
    await audit(
      tx,
      actor.employeeId,
      `canteen.refund_${approve ? "approve" : "reject"}`,
      "canteen_refunds",
      refund.id,
      {
        saleId: sale.id,
        total: num(sale.total),
      },
    );
    return { ok: true, id: refund.id };
  });
}

/**
 * Creates a menu item, or edits one. Stock is never set here: it changes only through stock moves and
 * sales. Sending the same new item again returns the first one.
 */
export async function saveMenuItem(
  input: MenuItemInput & { id?: string | undefined },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.stock");
    if (!actor) return fail("You do not have permission for this canteen action");
    const problem = menuItemProblem(input);
    if (problem) return fail(problem);
    const name = input.name.trim();
    await lockKey(tx, "canteen-item", name.toLowerCase());
    const [same] = await tx
      .select()
      .from(canteenItems)
      .where(sql`lower(${canteenItems.name}) = lower(${name})`);
    const values = {
      name,
      category: input.category.trim(),
      price: String(money(input.price)),
      cost: String(money(input.cost)),
      reorder: input.reorder,
      allergens: input.allergens.trim(),
      active: input.active,
    };
    if (same && same.id !== input.id) {
      const identical =
        !input.id &&
        same.category === values.category &&
        num(same.price) === money(input.price) &&
        num(same.cost) === money(input.cost) &&
        same.reorder === values.reorder &&
        same.allergens === values.allergens &&
        same.active === values.active;
      return identical
        ? { ok: true, id: same.id, replayed: true }
        : fail("This menu item already exists");
    }
    let id = input.id;
    if (id) {
      const updated = await tx
        .update(canteenItems)
        .set(values)
        .where(eq(canteenItems.id, id))
        .returning({ id: canteenItems.id });
      if (!updated.length) return fail("Menu item not found");
    } else {
      id = newId("FOOD");
      await tx.insert(canteenItems).values({ id, ...values });
    }
    await audit(tx, actor.employeeId, "canteen.item_saved", "canteen_items", id, {
      name,
      price: money(input.price),
      active: input.active,
    });
    return { ok: true, id };
  });
}

/**
 * Everything the canteen screens show, read from the server. Menu and stock moves need
 * module.canteen; wallets, sales and refunds also need a canteen money permission.
 */
export async function loadCanteen(identity: StaffIdentity) {
  const perms = serverPermsOf(identity.role);
  if (!perms.includes("module.canteen"))
    return { ok: false as const, message: "You do not have permission to view the canteen" };
  const moneyView = (
    [
      "canteen.sell",
      "canteen.topup",
      "canteen.wallet",
      "canteen.refund",
      "canteen.reports",
    ] as const
  ).some((p) => perms.includes(p));
  const { db } = getDb();
  const items = await db.select().from(canteenItems).orderBy(canteenItems.name);
  const moves = await db.select().from(canteenStockMoves).orderBy(canteenStockMoves.at);
  const wallets = moneyView ? await db.select().from(canteenWallets) : [];
  const entries = moneyView
    ? await db.select().from(canteenWalletEntries).orderBy(canteenWalletEntries.at)
    : [];
  const sales = moneyView ? await db.select().from(canteenSales).orderBy(canteenSales.at) : [];
  const lines = moneyView ? await db.select().from(canteenSaleLines) : [];
  const refunds = moneyView
    ? await db.select().from(canteenRefunds).orderBy(canteenRefunds.requestedAt)
    : [];
  // A cashier sees their own shifts; canteen.reports sees every drawer.
  const shifts = moneyView
    ? await db
        .select()
        .from(canteenShifts)
        .where(
          perms.includes("canteen.reports")
            ? undefined
            : eq(canteenShifts.cashierId, identity.employeeId),
        )
        .orderBy(canteenShifts.openedAt)
    : [];
  // Who can be served at the counter: ID, name and kind only, never the rest of a record.
  const customers =
    perms.includes("canteen.topup") || perms.includes("canteen.sell")
      ? [
          ...(
            await db
              .select({ id: students.studentId, name: students.name })
              .from(students)
              .where(sql`lower(${students.status}) = 'active'`)
              .orderBy(students.studentId)
          ).map((x) => ({ ...x, kind: "Student" as const })),
          ...(
            await db
              .select({ id: employees.employeeId, name: employees.name })
              .from(employees)
              .where(eq(employees.loginActive, true))
              .orderBy(employees.employeeId)
          ).map((x) => ({ ...x, kind: "Staff" as const })),
        ]
      : [];
  return {
    ok: true as const,
    customers,
    moneyView,
    shifts: shifts.map((x) => ({
      id: x.id,
      cashierId: x.cashierId,
      opening: num(x.opening),
      openedAt: x.openedAt.toISOString(),
      closedAt: x.closedAt ? x.closedAt.toISOString() : null,
      counted: x.counted === null ? null : num(x.counted),
      expected: x.expected === null ? null : num(x.expected),
      difference: x.difference === null ? null : num(x.difference),
      note: x.note,
      settlementStatus: x.settlementStatus,
      settlementRef: x.settlementRef,
    })),
    items: items.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      price: num(i.price),
      cost: num(i.cost),
      stock: i.stock,
      reorder: i.reorder,
      allergens: i.allergens,
      active: i.active,
    })),
    moves: moves.map((m) => ({
      id: m.id,
      itemId: m.itemId,
      qty: m.qty,
      kind: m.kind,
      ref: m.ref,
      byId: m.byId,
      at: m.at.toISOString(),
    })),
    wallets: wallets.map((w) => ({
      personId: w.personId,
      studentId: w.studentId,
      balance: num(w.balance),
      frozen: w.frozen,
      dailyLimit: num(w.dailyLimit),
      blockedItems: w.blockedItems as string[],
    })),
    entries: entries.map((e) => ({
      id: e.id,
      personId: e.personId,
      kind: e.kind,
      amount: num(e.amount),
      ref: e.ref,
      byId: e.byId,
      at: e.at.toISOString(),
      shiftId: e.shiftId,
    })),
    sales: sales.map((x) => ({
      id: x.id,
      day: x.day,
      personId: x.personId,
      studentId: x.studentId,
      mode: x.mode,
      total: num(x.total),
      tendered: num(x.tendered),
      change: num(x.change),
      refunded: x.refunded,
      byId: x.byId,
      at: x.at.toISOString(),
      shiftId: x.shiftId,
      lines: lines
        .filter((l) => l.saleId === x.id)
        .map((l) => ({
          itemId: l.itemId,
          name: l.name,
          qty: l.qty,
          price: num(l.price),
          cost: num(l.cost),
        })),
    })),
    refunds: refunds.map((r) => ({
      id: r.id,
      saleId: r.saleId,
      reason: r.reason,
      restock: r.restock,
      status: r.status,
      requestedBy: r.requestedBy,
      decidedBy: r.decidedBy,
      decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
      shiftId: r.shiftId,
    })),
  };
}

/**
 * Guardian portal: one student's own wallet, wallet entries and purchases. The caller must already
 * have verified the guardian session. No staff ID, cost price, drawer or other person is returned.
 */
export async function guardianCanteen(studentId: string) {
  const { db } = getDb();
  const [wallet] = await db
    .select()
    .from(canteenWallets)
    .where(eq(canteenWallets.personId, studentId));
  const entries = await db
    .select()
    .from(canteenWalletEntries)
    .where(eq(canteenWalletEntries.personId, studentId))
    .orderBy(canteenWalletEntries.at);
  const sales = await db
    .select()
    .from(canteenSales)
    .where(eq(canteenSales.studentId, studentId))
    .orderBy(canteenSales.at);
  const lines = sales.length
    ? await db
        .select()
        .from(canteenSaleLines)
        .where(
          inArray(
            canteenSaleLines.saleId,
            sales.map((x) => x.id),
          ),
        )
    : [];
  return {
    studentId,
    frozen: wallet?.frozen ?? false,
    dailyLimit: wallet ? num(wallet.dailyLimit) : 0,
    entries: entries.map((e) => ({
      id: e.id,
      kind: e.kind,
      amount: num(e.amount),
      ref: e.ref,
      at: e.at.toISOString(),
    })),
    sales: sales.map((x) => ({
      id: x.id,
      day: x.day,
      mode: x.mode,
      total: num(x.total),
      refunded: x.refunded,
      at: x.at.toISOString(),
      lines: lines
        .filter((l) => l.saleId === x.id)
        .map((l) => ({ itemId: l.itemId, name: l.name, qty: l.qty, price: num(l.price) })),
    })),
  };
}

/** Starts a cashier's drawer with its opening float. One open shift per cashier. */
export async function openShift(
  input: { opening: number; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.sell");
    if (!actor) return fail("You do not have permission for this canteen action");
    const key = `open:${input.idempotencyKey}`;
    await lockKey(tx, "canteen", key);
    // Serialises two opens by the same cashier that carry different keys.
    await lockKey(tx, "canteen-shift", actor.employeeId);
    const [prior] = await tx.select().from(canteenShifts).where(eq(canteenShifts.openKey, key));
    if (prior) {
      if (prior.cashierId !== actor.employeeId || num(prior.opening) !== money(input.opening))
        return fail("This request key was already used for a different shift");
      return { ok: true, id: prior.id, replayed: true };
    }
    if (await periodClosed(tx, today())) return fail("This accounting period is closed");
    const problem = cashAmountProblem(input.opening, "Enter a valid opening cash amount");
    if (problem) return fail(problem);
    if (await lockOpenShift(tx, actor.employeeId)) return fail("You already have an open shift");
    const id = `SHIFT-${crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
    await tx.insert(canteenShifts).values({
      id,
      cashierId: actor.employeeId,
      opening: money(input.opening).toFixed(2),
      openKey: key,
    });
    await audit(tx, actor.employeeId, "canteen.shift_open", "canteen_shifts", id, {
      opening: money(input.opening),
    });
    return { ok: true, id };
  });
}

/**
 * Closes the cashier's own shift. Expected cash comes from the server rows, never from the screen;
 * a difference from the counted cash needs a note.
 */
export async function closeShift(
  input: {
    shiftId: string;
    counted: number;
    note: string;
    idempotencyKey: string;
    /** The expected cash shown on the screen that sent the count. */
    seenExpected?: number | undefined;
  },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.sell");
    if (!actor) return fail("You do not have permission for this canteen action");
    const key = `close:${input.idempotencyKey}`;
    await lockKey(tx, "canteen", key);
    const [shift] = await tx
      .select()
      .from(canteenShifts)
      .where(eq(canteenShifts.id, input.shiftId))
      .for("update");
    if (!shift || shift.cashierId !== actor.employeeId)
      return fail("Open shift and valid counted cash are required");
    if (shift.closedAt) {
      if (shift.closeKey === key && num(shift.counted ?? 0) === money(input.counted))
        return { ok: true, id: shift.id, replayed: true };
      return fail("This shift is already closed");
    }
    if (await periodClosed(tx, today())) return fail("This accounting period is closed");
    const problem = cashAmountProblem(
      input.counted,
      "Open shift and valid counted cash are required",
    );
    if (problem) return fail(problem);
    const { expected } = await shiftMoney(tx, shift);
    if (input.seenExpected !== undefined && money(input.seenExpected) !== expected)
      return fail(
        "The drawer changed after this screen was loaded. Check the new expected amount and close again",
      );
    const counted = money(input.counted);
    const difference = money(counted - expected);
    const note = input.note.trim();
    if (difference !== 0 && !note) return fail("Explain the cash difference before closing");
    await tx
      .update(canteenShifts)
      .set({
        closedAt: new Date(),
        counted: counted.toFixed(2),
        expected: expected.toFixed(2),
        difference: difference.toFixed(2),
        note,
        closeKey: key,
      })
      .where(eq(canteenShifts.id, shift.id));
    await audit(tx, actor.employeeId, "canteen.shift_close", "canteen_shifts", shift.id, {
      expected,
      counted,
      difference,
    });
    return { ok: true, id: shift.id };
  });
}

/**
 * Hands a closed shift's takings to Accounts as a Pending income entry. Nothing posts to the ledger
 * here: another authorised person approves it in Finance (never the submitter or the cashier).
 */
export async function submitSettlement(
  input: { shiftId: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<CanteenResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity, "canteen.settle");
    if (!actor) return fail("You do not have permission for this canteen action");
    const key = `settlement:${input.idempotencyKey}`;
    await lockKey(tx, "canteen", key);
    const [shift] = await tx
      .select()
      .from(canteenShifts)
      .where(eq(canteenShifts.id, input.shiftId))
      .for("update");
    if (!shift) return fail("Close the shift first; each settlement can be submitted once");
    // Your own takings need only canteen.settle; another cashier's need the office permissions.
    if (
      shift.cashierId !== actor.employeeId &&
      !(actor.perms.includes("canteen.reports") && actor.perms.includes("finance.entry"))
    )
      return fail("You can hand over only your own shift");
    if (shift.settlementKey === key && shift.settlementRef) {
      if (shift.settlementStatus === "Rejected")
        return fail("Accounts rejected this submission. Refresh and submit again");
      return { ok: true, id: shift.settlementRef, replayed: true };
    }
    if (await periodClosed(tx, today())) return fail("This accounting period is closed");
    const totals = await shiftMoney(tx, shift);
    const problem = settlementProblem({
      closed: Boolean(shift.closedAt),
      status: shift.settlementStatus,
      difference: num(shift.difference ?? 0),
      net: totals.net,
    });
    if (problem) return fail(problem);
    const [submitter] = await tx
      .select({ name: employees.name })
      .from(employees)
      .where(eq(employees.employeeId, actor.employeeId));
    const entryId = newId("ME");
    const note = `${shift.id}: cash sales ${totals.cashSales}; prepaid wallet deposits ${totals.recharges}; refunds ${totals.refunds}. Wallet deposits are liabilities, not food revenue. Opening float excluded.`;
    await tx.insert(moneyEntries).values({
      id: entryId,
      idempotencyKey: `canteen-${key}`,
      kind: "income",
      day: today(),
      account: "Cash",
      head: "Canteen cash clearing",
      description: note,
      note,
      receivedBy: submitter?.name ?? "",
      amount: totals.net.toFixed(2),
      status: "Pending",
      byId: actor.employeeId,
    });
    await tx
      .update(canteenShifts)
      .set({ settlementStatus: "Pending", settlementRef: entryId, settlementKey: key })
      .where(eq(canteenShifts.id, shift.id));
    await audit(tx, actor.employeeId, "canteen.settlement_submit", "canteen_shifts", shift.id, {
      entryId,
      amount: totals.net,
    });
    return { ok: true, id: entryId };
  });
}
