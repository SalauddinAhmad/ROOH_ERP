// Browser side of procurement: requisitions, comparative statements, orders, fund requisitions and
// supplier payments. The school server is the only source: what is shown is kept in memory for this
// page session, never in browser storage, and is null until the server answers. Every write goes to
// the server first, and the screen then reloads what it holds.
import { sessionKeyStore, writeOnce } from "./canteen-write";
import {
  createCsFn,
  createFrFn,
  createPoFn,
  createRequisitionFn,
  createSpFn,
  decideCsFn,
  decideFrFn,
  decideRequisitionFn,
  procurementDataFn,
  receivePoFn,
} from "./ops-procurement.functions";
import type {
  CsInput,
  FrInput,
  PoInput,
  RequisitionInput,
  SpInput,
} from "./ops-procurement.server";
import { csItemsProblem, type Approval, type ProcurementData } from "./ops-rules";
import type { OpsResult } from "./ops.server";
import { createServerList } from "./server-list";

const list = createServerList<ProcurementData>(() => procurementDataFn());
export const useProcurement = list.use;
export const refreshProcurement = list.refresh;
const keys = sessionKeyStore();
type Draft<T> = Omit<T, "idempotencyKey">;
type Decision = Exclude<Approval, "Pending">;

/** Null when the server saved it; otherwise the sentence to show. The screen is read again either way. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<OpsResult>,
): Promise<string | null> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await list.refresh();
  return out.kind === "saved" ? null : out.message;
}

export const procurement = {
  async raise(d: Draft<RequisitionInput>): Promise<string | null> {
    if (!d.location.trim()) return "Specific location is required";
    if (d.lines.some((l) => !l.item || !(l.qty > 0))) return "Each item needs a name and quantity";
    return send({ requisition: d }, (idempotencyKey) =>
      createRequisitionFn({ data: { ...d, idempotencyKey } }),
    );
  },
  decideRequisition(id: string, decision: Decision): Promise<string | null> {
    return send({ decideRequisition: id, decision }, () =>
      decideRequisitionFn({ data: { id, decision } }),
    );
  },
  /** Blank quote boxes are left out before the three-quote rule is checked. */
  async addCs(d: Draft<CsInput>): Promise<string | null> {
    const items = d.items.map((it) => ({
      ...it,
      quotes: it.quotes.filter((q) => q.supplierId && q.price > 0),
    }));
    const problem = csItemsProblem(items);
    if (problem) return problem;
    const input = { reqId: d.reqId, items };
    return send({ cs: input }, (idempotencyKey) =>
      createCsFn({ data: { ...input, idempotencyKey } }),
    );
  },
  decideCs(id: string, decision: Decision): Promise<string | null> {
    return send({ decideCs: id, decision }, () => decideCsFn({ data: { id, decision } }));
  },
  async issueOrder(d: Draft<PoInput>): Promise<string | null> {
    if (d.endDate < d.startDate) return "End date cannot be before the start date";
    if (!(d.vatPct >= 0 && d.vatPct <= 50) || !(d.taxPct >= 0 && d.taxPct <= 50))
      return "VAT and tax must be between 0% and 50%";
    return send({ po: d }, (idempotencyKey) => createPoFn({ data: { ...d, idempotencyKey } }));
  },
  receive(id: string): Promise<string | null> {
    return send({ receive: id }, () => receivePoFn({ data: { id } }));
  },
  async raiseFr(d: Draft<FrInput>): Promise<string | null> {
    if (d.lines.some((l) => !(l.amount > 0))) return "Each line needs an amount";
    return send({ fr: d }, (idempotencyKey) => createFrFn({ data: { ...d, idempotencyKey } }));
  },
  async raiseSp(d: Draft<SpInput>): Promise<string | null> {
    if (d.lines.some((l) => !(l.amount > 0))) return "Each line needs an amount";
    return send({ sp: d }, (idempotencyKey) => createSpFn({ data: { ...d, idempotencyKey } }));
  },
  /** Approving a supplier payment makes the server post it to Finance, once. */
  decideFr(id: string, decision: Decision): Promise<string | null> {
    return send({ decideFr: id, decision }, () => decideFrFn({ data: { id, decision } }));
  },
};
