import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import { freshStorage } from "./test-helpers";

// HR signs one Karz step and nothing else in Finance. The real server functions run here with the
// real requireStaff() gate and a real staff session in an in-memory PostgreSQL (PGlite).
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
const session = { token: "" };

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: () => session.token,
  setResponseStatus: () => {},
}));
vi.mock("@tanstack/react-start", () => {
  type Next = (o: { context: object }) => Promise<unknown>;
  type Gate = { run: (o: { next: Next }) => Promise<unknown> };
  return {
    createMiddleware: () => ({ server: (run: Gate["run"]) => ({ run }) }),
    createServerFn: () => {
      let gate: Gate;
      let check = (d: unknown) => d;
      const builder = {
        middleware([g]: Gate[]) {
          gate = g!;
          return builder;
        },
        inputValidator(v: (d: unknown) => unknown) {
          check = v;
          return builder;
        },
        handler(h: (o: { data: unknown; context: object }) => unknown) {
          const own = gate;
          const parse = check;
          return (input?: { data?: unknown }) =>
            own.run({ next: async ({ context }) => h({ data: parse(input?.data), context }) });
        },
      };
      return builder;
    },
  };
});

type Call = (input?: { data?: unknown }) => Promise<unknown>;

const tokenOf = (id: string) => createHash("sha256").update(id).digest("hex");
const signInAs = (id: string) => void (session.token = tokenOf(id));
const REFUSED = /do not have permission/;

const PEOPLE = [
  ["emp-1", "Chairman", "super_admin"],
  ["emp-3", "Teacher One", "teacher"],
  ["emp-4", "HR", "hr_admin"],
  ["emp-5", "Teacher Two", "teacher"],
] as const;

async function loan(id: string, empId: string, requestedBy: string) {
  const { today } = await import("./dates");
  await testDb.insert(schema.karzLoans).values({
    id,
    empId,
    day: today(),
    reason: "Medical",
    amount: "12000",
    months: 6,
    monthly: "2000",
    requestedBy,
  });
}

describe("HR's narrow Karz access", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort())
      await pg.exec(
        readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    for (const [employeeId, name, role] of PEOPLE) {
      await testDb.insert(schema.employees).values({ employeeId, name, role });
      await testDb.insert(schema.authSessions).values({
        tokenHash: createHash("sha256").update(tokenOf(employeeId)).digest("hex"),
        kind: "staff",
        subjectId: employeeId,
        authVersion: (await testDb.select().from(schema.employees)).find(
          (e) => e.employeeId === employeeId,
        )!.authVersion,
        expiresAt: new Date(Date.now() + 86_400_000),
      });
    }
    await loan("KZ-teacher", "emp-3", "emp-3");
    await loan("KZ-hr-own", "emp-4", "emp-4");
    await loan("KZ-hr-entered", "emp-5", "emp-4");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("hr_admin has the Karz permission and no general finance permission", async () => {
    const { serverPermsOf } = await import("./hr-store");
    const perms = serverPermsOf("hr_admin");
    expect(perms).toContain("finance.karz_hr");
    expect(perms.filter((p) => p === "module.finance" || /^(finance|fees)\./.test(p))).toEqual([
      "finance.karz_hr",
    ]);
    for (const role of ["teacher", "accountant", "head_accountant", "staff"])
      expect(serverPermsOf(role)).not.toContain("finance.karz_hr");
  });

  it("a role list saved before the permission gains it once, and stays off when taken away", async () => {
    let memory = freshStorage();
    const first = await import("./hr-store");
    const saved = { ...first.getHR(), karzHrAdded: undefined };
    saved.rolePerms = { ...saved.rolePerms, hr_admin: ["module.hr"] };
    memory.set("rooh-hr-store-v2", JSON.stringify(saved));
    const reopen = async () => {
      const copy = [...memory];
      memory = freshStorage();
      for (const [k, v] of copy) memory.set(k, v);
      return import("./hr-store");
    };
    const second = await reopen();
    expect(second.getHR().rolePerms.hr_admin).toEqual(["module.hr", "finance.karz_hr"]);
    second.hr.setRolePerm("hr_admin", "finance.karz_hr", false);
    const third = await reopen();
    expect(third.getHR().rolePerms.hr_admin).toEqual(["module.hr"]);
    vi.resetModules();
  });

  it("the HR read returns only undecided requests, without money records", async () => {
    const { karzHrQueueFn } = await import("./finance-karz.functions");
    signInAs("emp-4");
    const rows = (await (karzHrQueueFn as unknown as Call)()) as Record<string, unknown>[];
    expect(rows.map((r) => [r["id"], r["canSign"]]).sort()).toEqual([
      ["KZ-hr-entered", false],
      ["KZ-hr-own", false],
      ["KZ-teacher", true],
    ]);
    expect(Object.keys(rows[0]!).sort()).toEqual(
      [
        "amount",
        "canSign",
        "date",
        "designation",
        "empId",
        "id",
        "months",
        "monthly",
        "name",
        "reason",
        "session",
      ].sort(),
    );
    signInAs("emp-3");
    await expect((karzHrQueueFn as unknown as Call)()).rejects.toThrow(REFUSED);
  });

  it("every other finance server function refuses hr_admin, reads and writes alike", async () => {
    const modules = [
      await import("./finance-state.functions"),
      await import("./finance-entries.functions"),
      await import("./finance-ledger.functions"),
      await import("./finance-petty-bills.functions"),
      await import("./finance-controls.functions"),
      await import("./finance-month-close.functions"),
      await import("./finance-opening.functions"),
      await import("./finance-karz.functions"),
    ];
    const { today } = await import("./dates");
    // These have no permission on the gate: the rule is inside the server module, so they get real data.
    const decidedInside: Record<string, unknown> = {
      closeMonthFn: { month: "2020-01" },
      setOpeningBalanceFn: { account: "Cash", amount: 5, asOf: today() },
      requestKarzFn: {
        empId: "emp-3",
        designation: "Teacher",
        day: today(),
        reason: "Medical",
        amount: 100,
        months: 1,
        session: "2026-2027",
      },
      signKarzFn: { loanId: "KZ-teacher", step: "Manager", decision: "Approved" },
    };
    signInAs("emp-4");
    let checked = 0;
    for (const m of modules)
      for (const [name, fn] of Object.entries(m) as [string, Call][]) {
        if (name === "karzHrQueueFn") continue;
        checked++;
        if (name in decidedInside)
          expect(await fn({ data: decidedInside[name] }), name).toMatchObject({ ok: false });
        else await expect(fn({ data: {} }), name).rejects.toThrow(REFUSED);
      }
    expect(checked).toBeGreaterThanOrEqual(25);
    const ledger = await testDb.select().from(schema.financeLedger);
    expect(ledger).toEqual([]);
  });

  it("the fee functions refuse hr_admin: the fee list, collection, approval and discounts", async () => {
    const fees = await import("./finance-fees.functions");
    const { today } = await import("./dates");
    const day = today();
    const month = day.slice(0, 7);
    const calls: [Call, unknown][] = [
      [fees.loadFeeStateFn as unknown as Call, undefined],
      [fees.loadStudentFeesFn as unknown as Call, { studentId: "S-1" }],
      [
        fees.addChargesFn as unknown as Call,
        {
          items: [
            {
              studentId: "S-1",
              month,
              typeName: "Tuition",
              description: "",
              amount: 1,
              dueDate: day,
              kind: "Regular",
            },
          ],
        },
      ],
      [fees.voidChargeFn as unknown as Call, { id: "c" }],
      [
        fees.collectFeeFn as unknown as Call,
        {
          studentId: "S-1",
          day,
          mode: "Cash",
          reference: "",
          note: "",
          lines: [{ chargeId: "c", amount: 1 }],
        },
      ],
      [fees.decideFeeReceiptFn as unknown as Call, { id: "r", decision: "Approved" }],
      [
        fees.recommendConcessionFn as unknown as Call,
        {
          studentId: "S-1",
          discountType: "Sibling",
          applicableFor: "Tuition",
          mode: "%",
          value: 1,
          reason: "x",
        },
      ],
      [fees.decideConcessionFn as unknown as Call, { id: "d", decision: "Approved" }],
    ];
    signInAs("emp-4");
    for (const [fn, data] of calls) expect(await fn({ data })).toMatchObject({ ok: false });
    expect(await testDb.select().from(schema.feeCharges)).toEqual([]);
  });

  it("teachers see no fee amounts; exam staff get only clear or due", async () => {
    const fees = await import("./finance-fees.functions");
    const state = fees.loadFeeStateFn as unknown as Call;
    const one = fees.loadStudentFeesFn as unknown as Call;
    const flags = fees.loadDueFlagsFn as unknown as Call;
    const { today } = await import("./dates");
    await testDb.insert(schema.students).values([
      { studentId: "S-DUE", name: "Owes", status: "Active" },
      { studentId: "S-OK", name: "Paid", status: "Active" },
    ]);
    await testDb.insert(schema.feeCharges).values({
      id: "IN-DUE",
      studentId: "S-DUE",
      month: "2026-12",
      typeName: "Tuition Fee",
      description: "",
      amount: "5500",
      dueDate: today(),
      kind: "Regular",
      createdOn: today(),
      createdBy: "emp-1",
    });
    signInAs("emp-3");
    for (const answer of [await state(), await one({ data: { studentId: "S-DUE" } })])
      expect(answer).toEqual({ ok: false, message: expect.stringMatching(/permission/) });
    const got = await flags({ data: { studentIds: ["S-DUE", "S-OK", "NOBODY"] } });
    expect(got).toEqual({ ok: true, flags: { "S-DUE": "due", "S-OK": "clear" } });
    signInAs("emp-4");
    await expect(flags({ data: { studentIds: ["S-DUE"] } })).rejects.toThrow(REFUSED);
    signInAs("emp-1");
    expect(await one({ data: { studentId: "S-DUE" } })).toMatchObject({
      ok: true,
      charges: [{ id: "IN-DUE", due: 5500 }],
    });
    await testDb.delete(schema.feeCharges);
  });

  it("HR signs only the HR step, and not its own loan or one it entered", async () => {
    const { signKarzFn, disburseKarzFn, repayKarzFn } = await import("./finance-karz.functions");
    const sign = signKarzFn as unknown as Call;
    const hr = (loanId: string, step = "HR") =>
      sign({ data: { loanId, step, decision: "Approved" } });
    signInAs("emp-4");
    expect(await hr("KZ-hr-own")).toEqual({ ok: false, message: expect.stringMatching(/own/) });
    expect(await hr("KZ-hr-entered")).toEqual({
      ok: false,
      message: expect.stringMatching(/entered this request/),
    });
    expect(await hr("KZ-teacher", "Super Admin")).toMatchObject({ ok: false });
    expect(await hr("KZ-teacher")).toEqual({ ok: true });
    expect(await hr("KZ-teacher")).toMatchObject({ ok: false });
    await expect(
      (disburseKarzFn as unknown as Call)({ data: { loanId: "KZ-teacher", account: "Cash" } }),
    ).rejects.toThrow(REFUSED);
    await expect(
      (repayKarzFn as unknown as Call)({ data: { loanId: "KZ-teacher", amount: 1 } }),
    ).rejects.toThrow(REFUSED);
    const signed = await testDb.select().from(schema.karzApprovals);
    expect(signed.map((a) => [a.loanId, a.step, a.byId])).toEqual([["KZ-teacher", "HR", "emp-4"]]);
  });
});
