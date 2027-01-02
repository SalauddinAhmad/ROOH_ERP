import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshStorage } from "./test-helpers";
import {
  expenseFromRow,
  incomeFromRow,
  transferFromRow,
  type ServerMoneyRow,
} from "./finance-entry-sync";

// The server functions are replaced here: these tests check the browser side only (mapping, the
// date and amount guard, the idempotency key, and the reload after a change). The server rules are
// tested in finance-entry-details.server.test.ts and finance-idempotency.server.test.ts.
const serverCalls = vi.hoisted(() => ({
  create: vi.fn(),
  decide: vi.fn(),
  transfer: vi.fn(),
  list: vi.fn(),
  listTransfers: vi.fn(),
  heads: vi.fn(),
}));
vi.mock("./finance-heads.functions", () => ({
  listFinanceHeadsFn: serverCalls.heads,
  addFinanceHeadFn: vi.fn(),
  setFinanceHeadActiveFn: vi.fn(),
}));
vi.mock("./finance-month-close.functions", () => ({ listClosedMonthsFn: async () => [] }));
vi.mock("./finance-entries.functions", () => ({
  createMoneyEntryFn: serverCalls.create,
  decideMoneyEntryFn: serverCalls.decide,
  createTransferFn: serverCalls.transfer,
  listMoneyEntriesFn: serverCalls.list,
  listTransfersFn: serverCalls.listTransfers,
}));

beforeEach(() => {
  freshStorage();
  vi.clearAllMocks();
  serverCalls.list.mockResolvedValue([]);
  serverCalls.listTransfers.mockResolvedValue([]);
  serverCalls.heads.mockResolvedValue({ income: [], expense: [] });
});

const row = (over: Partial<ServerMoneyRow> = {}): ServerMoneyRow => ({
  id: "ME-1",
  kind: "income",
  date: "2026-04-10",
  account: "Bank",
  head: "Tuition",
  studentId: "",
  description: "",
  campus: "Main Campus",
  qty: 2,
  note: "term 2",
  receivedBy: "Accounts Desk",
  subHead: "",
  expenseType: "",
  payee: "",
  amount: 1500,
  status: "Pending",
  byId: "emp-1",
  checkedBy: "",
  ...over,
});

describe("mapping server rows to the Finance screen shapes", () => {
  it("an income with a student ID is a Student entry; without one it is General", () => {
    expect(incomeFromRow(row({ studentId: "S-100" })).kind).toBe("Student");
    expect(incomeFromRow(row({ studentId: "" })).kind).toBe("General");
  });

  it("income keeps quantity, campus, note and received-by", () => {
    expect(incomeFromRow(row())).toEqual({
      id: "ME-1",
      kind: "General",
      date: "2026-04-10",
      head: "Tuition",
      studentId: "",
      qty: 2,
      amount: 1500,
      account: "Bank",
      campus: "Main Campus",
      note: "term 2",
      receivedBy: "Accounts Desk",
      byId: "emp-1",
      status: "Pending",
      checkedBy: "",
    });
  });

  it("income falls back to the description when the note is empty", () => {
    expect(incomeFromRow(row({ note: "", description: "Diary sale" })).note).toBe("Diary sale");
  });

  it("expense maps expense type to type and payee to to", () => {
    const e = expenseFromRow(
      row({
        kind: "expense",
        head: "Stationery",
        subHead: "Office",
        expenseType: "OPEX",
        payee: "Star Traders",
        description: "Paper reams",
        account: "Cash",
        amount: 250,
      }),
    );
    expect(e).toMatchObject({
      head: "Stationery",
      subHead: "Office",
      type: "OPEX",
      to: "Star Traders",
      description: "Paper reams",
      account: "Cash",
      amount: 250,
    });
  });

  it("transfer keeps both accounts and the note", () => {
    expect(
      transferFromRow({
        id: "TR-1",
        date: "2026-04-11",
        from: "Bank",
        to: "Cash",
        amount: 1000,
        note: "to cash",
        byId: "emp-1",
      }),
    ).toEqual({
      id: "TR-1",
      date: "2026-04-11",
      from: "Bank",
      to: "Cash",
      amount: 1000,
      note: "to cash",
      byId: "emp-1",
    });
  });
});

describe("server-backed finance writes", () => {
  it("refuses a zero amount before any server call", async () => {
    const { submitServerIncome } = await import("./finance-store");
    const r = await submitServerIncome({
      kind: "General",
      date: "2026-04-10",
      head: "Donation",
      studentId: "",
      qty: 1,
      amount: 0,
      account: "Cash",
      campus: "",
      note: "",
      receivedBy: "",
    });
    expect(r).toEqual({ ok: false, error: "Amount must be more than 0" });
    expect(serverCalls.create).not.toHaveBeenCalled();
  });

  it("refuses a transfer between the same account before any server call", async () => {
    const { submitServerTransfer } = await import("./finance-store");
    const r = await submitServerTransfer({
      date: "2026-04-10",
      from: "Cash",
      to: "Cash",
      amount: 100,
      note: "",
    });
    expect(r).toEqual({ ok: false, error: "Choose two different accounts" });
    expect(serverCalls.transfer).not.toHaveBeenCalled();
  });

  it("sends one idempotency key per submit and reloads the lists after the server accepts", async () => {
    serverCalls.create.mockResolvedValue({ ok: true });
    serverCalls.list.mockImplementation(async ({ data }: { data: { kind: string } }) =>
      data.kind === "income" ? [row({ id: "ME-9" })] : [],
    );
    const { submitServerIncome, getFinance } = await import("./finance-store");
    const r = await submitServerIncome({
      kind: "General",
      date: "2026-04-10",
      head: "Donation",
      studentId: "",
      qty: 2,
      amount: 1500,
      account: "Bank",
      campus: "Main Campus",
      note: "term 2",
      receivedBy: "Accounts Desk",
    });
    expect(r).toEqual({ ok: true });
    const sent = serverCalls.create.mock.calls[0]?.[0]?.data;
    expect(sent.kind).toBe("income");
    expect(sent.idempotencyKey).toMatch(/^[0-9a-f]{32}$/);
    expect(getFinance().incomes.map((x) => x.id)).toEqual(["ME-9"]);
  });

  it("shows the server's refusal and does not reload when the server says no", async () => {
    serverCalls.create.mockResolvedValue({ ok: false, message: "The month is closed" });
    const { submitServerExpense } = await import("./finance-store");
    const r = await submitServerExpense({
      date: "2026-04-10",
      head: "Stationery",
      subHead: "",
      type: "OPEX",
      to: "Star Traders",
      campus: "",
      account: "Cash",
      description: "Paper",
      amount: 250,
    });
    expect(r).toEqual({ ok: false, error: "The month is closed" });
    expect(serverCalls.list).not.toHaveBeenCalled();
  });

  it("returns a clear message when the server cannot be reached", async () => {
    serverCalls.decide.mockRejectedValue(new Error("The school server is busy. Please try again."));
    const { decideServerEntry } = await import("./finance-store");
    expect(await decideServerEntry("ME-1", "Approved")).toEqual({
      ok: false,
      error: "The school server is busy. Please try again.",
    });
  });
});
