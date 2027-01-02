// Browser side of the store: customers, vendors, suppliers, products, sales, purchases and their
// payments. The school server is the only source: what is shown is kept in memory for this page
// session, never in browser storage, and is null until the server answers. Every write goes to the
// server first, and the screen then reloads what it holds. The server alone moves stock and posts
// the money entry to Finance.
import { sessionKeyStore, writeOnce } from "./canteen-write";
import {
  archivePartyFn,
  archiveProductFn,
  archiveSupplierFn,
  listPayeesFn,
  opsDataFn,
  recordDealFn,
  recordDealPaymentFn,
  savePartyFn,
  saveProductFn,
  saveSupplierFn,
} from "./ops.functions";
import {
  dealInputProblem,
  partyProblem,
  productProblem,
  supplierProblem,
  type Account,
  type Line,
  type OpsData,
  type PartyFields,
  type PartyKind,
  type Payee,
  type ProductFields,
  type SupplierFields,
} from "./ops-rules";
import type { OpsResult } from "./ops.server";
import { createServerList } from "./server-list";

const data = createServerList<OpsData>(() => opsDataFn());
const payees = createServerList<Payee[]>(() => listPayeesFn());
export const useOpsData = data.use;
export const refreshOps = data.refresh;
export const usePayees = payees.use;
export const refreshPayees = payees.refresh;
const keys = sessionKeyStore();

export interface DealDraft {
  kind: "Sale" | "Purchase";
  partyId: string;
  day: string;
  lines: Line[];
  extraDiscount: number;
  discType: "৳" | "%";
  paid: number;
  account: Account;
}
export type Saved = { error: string } | { id: string };

/** Saves through the server, then reloads whatever the answer was. */
async function write(
  details: unknown,
  call: (idempotencyKey: string) => Promise<OpsResult>,
): Promise<Saved> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await data.refresh();
  return out.kind === "saved" ? { id: out.result.id ?? "" } : { error: out.message };
}

/** Null when the server saved it; otherwise the sentence to show. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<OpsResult>,
): Promise<string | null> {
  const out = await write(details, call);
  return "error" in out ? out.error : null;
}

export const trade = {
  async saveParty(kind: PartyKind, fields: PartyFields, id?: string): Promise<string | null> {
    const problem = partyProblem(kind, fields);
    if (problem) return problem;
    const input = { ...fields, kind, ...(id ? { id } : {}) };
    return send({ party: input }, (idempotencyKey) =>
      savePartyFn({ data: { ...input, idempotencyKey } }),
    );
  },
  removeParty(id: string): Promise<string | null> {
    return send({ removeParty: id }, (idempotencyKey) =>
      archivePartyFn({ data: { id, idempotencyKey } }),
    );
  },
  async saveSupplier(fields: SupplierFields, id?: string): Promise<string | null> {
    const problem = supplierProblem(fields);
    if (problem) return problem;
    const input = { ...fields, ...(id ? { id } : {}) };
    return send({ supplier: input }, (idempotencyKey) =>
      saveSupplierFn({ data: { ...input, idempotencyKey } }),
    );
  },
  removeSupplier(id: string): Promise<string | null> {
    return send({ removeSupplier: id }, (idempotencyKey) =>
      archiveSupplierFn({ data: { id, idempotencyKey } }),
    );
  },
  async saveProduct(fields: ProductFields, id?: string): Promise<string | null> {
    const problem = productProblem(fields);
    if (problem) return problem;
    const input = { ...fields, ...(id ? { id } : {}) };
    return send({ product: input }, (idempotencyKey) =>
      saveProductFn({ data: { ...input, idempotencyKey } }),
    );
  },
  removeProduct(id: string): Promise<string | null> {
    return send({ removeProduct: id }, (idempotencyKey) =>
      archiveProductFn({ data: { id, idempotencyKey } }),
    );
  },
  /** A sale or purchase bill. The server checks stock and the closed month, and posts the money. */
  async saveDeal(d: DealDraft): Promise<Saved> {
    if (!d.partyId) return { error: `Choose a ${d.kind === "Sale" ? "customer" : "vendor"}` };
    if (d.lines.some((l) => !l.productId))
      return { error: "Each line needs an item, whole quantity and price" };
    const problem = dealInputProblem({ ...d, partyFound: true });
    if (problem) return { error: problem };
    return write({ deal: d }, (idempotencyKey) => recordDealFn({ data: { ...d, idempotencyKey } }));
  },
  /**
   * Money received or paid against a bill. The same bill and amount keep one key until the server
   * answers, so a retry after a lost reply cannot pay twice.
   */
  payDeal(dealId: string, amount: number, account: Account): Promise<string | null> {
    if (!(amount > 0)) return Promise.resolve("Amount must be more than 0");
    const input = { dealId, amount, account };
    return send({ pay: input }, (idempotencyKey) =>
      recordDealPaymentFn({ data: { ...input, idempotencyKey } }),
    );
  },
};
