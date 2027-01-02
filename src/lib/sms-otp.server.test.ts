import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "./db/schema";
import {
  auditLog,
  feeCharges,
  guardianLogins,
  guardianOtps,
  smsGateways,
  smsSettings,
  students,
} from "./db/schema";
import { sha256, type StaffIdentity } from "./auth.server";

// Real SQL on an in-memory PostgreSQL with every committed migration applied.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const admin: StaffIdentity = { employeeId: "EMP-000", name: "Admin", role: "super_admin" };
const accountant: StaffIdentity = { employeeId: "EMP-001", name: "Acc", role: "accountant" };
const PHONE = "+8801712000001";

const { setGuardianPassword, guardianSignIn } = await import("./guardian-login.server");
const {
  addSmsGateway,
  getSmsSettings,
  getSmsStatus,
  listSmsGateways,
  saveSmsSettings,
  sendDueReminders,
  startGuardianOtp,
  verifyGuardianOtp,
} = await import("./sms-otp.server");

const GATEWAY = {
  name: "Gateway X",
  senderId: "ROOH",
  apiUrl: "https://sms.example.test/send",
};

const ON = {
  enabled: true,
  provider: "Gateway X",
  otpMinutes: 10,
  maxTries: 3,
  resendSeconds: 60,
  template: "Code {code} is valid for {minutes} minutes.",
};

/** The code the server sent, read back from the fake gateway's request body. */
function sentCode(fetchMock: ReturnType<typeof vi.fn>): string {
  const last = fetchMock.mock.calls.at(-1);
  const body = JSON.parse(String((last?.[1] as RequestInit).body)) as { message: string };
  return /(\d{6})/.exec(body.message)![1]!;
}

describe("guardian login codes (SMS)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    process.env["SMS_API_KEY"] = "test-key-123";
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort()) {
      await pg.exec(
        readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    }
    await pg.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'), ('EMP-001','Acc','accountant')`,
    );
    await testDb.insert(students).values([
      { studentId: "S-1", name: "Test", status: "Active", guardianPhone: PHONE },
      { studentId: "S-2", name: "NoPhone", status: "Active", guardianPhone: "" },
    ]);
    expect((await setGuardianPassword("S-1", "123456", admin)).ok).toBe(true);
    expect((await setGuardianPassword("S-2", "123456", admin)).ok).toBe(true);
    expect((await addSmsGateway(admin, GATEWAY)).ok).toBe(true);
  });
  afterAll(async () => {
    await pg.close();
  });
  beforeEach(async () => {
    fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await testDb.delete(guardianOtps);
    await testDb.delete(smsSettings);
    await testDb.update(guardianLogins).set({ phoneVerified: false });
  });

  it("sends one code when sign-ins for one student arrive together", async () => {
    await saveSmsSettings(admin, ON);
    const results = await Promise.all([1, 2, 3, 4].map(() => startGuardianOtp("S-1")));
    expect(results.every((r) => r.kind === "sent")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is off by default, so a password sign-in goes on without a code", async () => {
    const view = await getSmsSettings(admin);
    expect(view?.enabled).toBe(false);
    expect(view?.apiKeySet).toBe(true);
    expect(await startGuardianOtp("S-1")).toEqual({ kind: "skip" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gateways: only office settings holders can add or list them; a name is used once; https only", async () => {
    expect(await listSmsGateways(accountant)).toBeNull();
    expect(await addSmsGateway(accountant, { ...GATEWAY, name: "Other" })).toMatchObject({
      ok: false,
      message: expect.stringContaining("permission"),
    });
    expect(await addSmsGateway(admin, GATEWAY)).toMatchObject({
      ok: false,
      message: expect.stringContaining("already exists"),
    });
    expect(
      await addSmsGateway(admin, { ...GATEWAY, name: "Plain", apiUrl: "http://sms.example.test" }),
    ).toMatchObject({ ok: false, message: expect.stringContaining("https") });
    expect((await addSmsGateway(admin, { ...GATEWAY, name: "Second" })).ok).toBe(true);
    const list = await listSmsGateways(admin);
    expect(list?.map((g) => g.name)).toEqual(["Gateway X", "Second"]);
    expect(JSON.stringify(list)).not.toContain("test-key");
    const [saved] = await testDb.select().from(smsGateways).where(eq(smsGateways.name, "Second"));
    expect(saved?.apiUrl).toBe(GATEWAY.apiUrl);
  });

  it("the status for other screens shows provider and on/off, never the key or URL", async () => {
    expect(await getSmsStatus()).toEqual({ enabled: false, provider: "Not connected" });
    await saveSmsSettings(admin, ON);
    expect(await getSmsStatus()).toEqual({ enabled: true, provider: "Gateway X" });
  });

  it("only office settings holders can read or save the settings", async () => {
    expect(await getSmsSettings(accountant)).toBeNull();
    expect(await saveSmsSettings(accountant, ON)).toEqual({
      ok: false,
      message: expect.stringContaining("permission"),
    });
    expect((await saveSmsSettings(admin, ON)).ok).toBe(true);
  });

  it("refuses to turn codes on without a gateway, or to pick one that is not in the list, or a template with no code", async () => {
    expect(await saveSmsSettings(admin, { ...ON, provider: "Not connected" })).toMatchObject({
      ok: false,
    });
    expect(await saveSmsSettings(admin, { ...ON, provider: "Unknown GW" })).toMatchObject({
      ok: false,
      message: expect.stringContaining("from the list"),
    });
    expect(await saveSmsSettings(admin, { ...ON, template: "No code in this text" })).toMatchObject(
      { ok: false, message: expect.stringContaining("{code}") },
    );
  });

  it("sends the code with the server key, and stores only its hash", async () => {
    expect((await saveSmsSettings(admin, ON)).ok).toBe(true);
    expect(await startGuardianOtp("S-1")).toEqual({ kind: "sent", maskedPhone: "••••••••••0001" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(GATEWAY.apiUrl);
    expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer test-key-123");
    const body = JSON.parse(String(init.body)) as { to: string; from: string; message: string };
    expect(body.to).toBe(PHONE);
    expect(body.from).toBe(GATEWAY.senderId);
    expect(body.message).toMatch(/Code \d{6} is valid for 10 minutes\./);
    const [row] = await testDb.select().from(guardianOtps);
    expect(row?.codeHash).toBe(await sha256(`otp:S-1:${sentCode(fetchMock)}`));
  });

  it("a resend inside the wait time sends nothing new", async () => {
    await saveSmsSettings(admin, ON);
    await startGuardianOtp("S-1");
    expect(await startGuardianOtp("S-1")).toEqual({ kind: "sent", maskedPhone: "••••••••••0001" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails cleanly with no key on the server and leaves no code behind", async () => {
    await saveSmsSettings(admin, ON);
    const key = process.env["SMS_API_KEY"];
    delete process.env["SMS_API_KEY"];
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await startGuardianOtp("S-1")).kind).toBe("failed");
    } finally {
      process.env["SMS_API_KEY"] = key;
      spy.mockRestore();
    }
    expect(await testDb.select().from(guardianOtps)).toHaveLength(0);
  });

  it("a guardian with no phone number on file gets a clear failure", async () => {
    await saveSmsSettings(admin, ON);
    expect(await startGuardianOtp("S-2")).toMatchObject({ kind: "failed" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("counts wrong codes, locks at the limit even for the right code, and a right code clears it", async () => {
    await saveSmsSettings(admin, ON);
    await startGuardianOtp("S-1");
    const right = sentCode(fetchMock);
    const wrong = right === "000000" ? "111111" : "000000";
    for (let i = 0; i < 3; i++) {
      expect(await verifyGuardianOtp("S-1", wrong)).toMatchObject({ ok: false });
    }
    expect(await verifyGuardianOtp("S-1", right)).toEqual({
      ok: false,
      message: expect.stringContaining("Too many"),
    });
  });

  it("a right code verifies the phone once and removes the code", async () => {
    await saveSmsSettings(admin, ON);
    await startGuardianOtp("S-1");
    expect(await verifyGuardianOtp("S-1", sentCode(fetchMock))).toEqual({ ok: true });
    expect(await testDb.select().from(guardianOtps)).toHaveLength(0);
    const [login] = await testDb
      .select({ phoneVerified: guardianLogins.phoneVerified })
      .from(guardianLogins)
      .where(eq(guardianLogins.studentId, "S-1"));
    expect(login?.phoneVerified).toBe(true);
  });

  it("rejects an expired code", async () => {
    await saveSmsSettings(admin, ON);
    await startGuardianOtp("S-1");
    const code = sentCode(fetchMock);
    await testDb
      .update(guardianOtps)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(guardianOtps.studentId, "S-1"));
    expect(await verifyGuardianOtp("S-1", code)).toEqual({
      ok: false,
      message: expect.stringContaining("expired"),
    });
  });

  it("the password check alone sends no code; only startGuardianOtp sends one", async () => {
    await saveSmsSettings(admin, ON);
    const r = await guardianSignIn("S-1", "123456");
    expect(r).toMatchObject({ ok: true, phoneVerified: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await startGuardianOtp("S-1")).toMatchObject({ kind: "sent" });
  });

  it("due reminders: a chosen gateway and module.fees are needed; amount and phone come from the server; no-phone and nothing-due are skipped", async () => {
    await testDb.insert(feeCharges).values([
      {
        id: "C-1",
        studentId: "S-1",
        month: "2026-12",
        typeName: "Tuition",
        description: "",
        amount: "1500",
        dueDate: "2026-12-10",
        kind: "Regular",
        createdOn: "2026-12-01",
        status: "Active",
      },
      {
        id: "C-2",
        studentId: "S-2",
        month: "2026-12",
        typeName: "Tuition",
        description: "",
        amount: "800",
        dueDate: "2026-12-10",
        kind: "Regular",
        createdOn: "2026-12-01",
        status: "Active",
      },
    ]);
    const tpl = "Dear {name}, due {due} for {months} (ID {id}).";
    try {
      // No gateway chosen: nothing is sent.
      expect(await sendDueReminders(admin, ["S-1"], tpl)).toMatchObject({ ok: false });
      expect(fetchMock).not.toHaveBeenCalled();

      await saveSmsSettings(admin, ON);
      const teacher: StaffIdentity = { employeeId: "EMP-900", name: "T", role: "teacher" };
      expect(await sendDueReminders(teacher, ["S-1"], tpl)).toMatchObject({ ok: false });
      expect(fetchMock).not.toHaveBeenCalled();

      expect(await sendDueReminders(admin, ["S-1", "S-2", "S-404"], tpl)).toEqual({
        ok: true,
        sent: 1,
        failed: 0,
        noPhone: 1,
        noDue: 1,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)) as {
        to: string;
        message: string;
      };
      expect(body.to).toBe(PHONE);
      expect(body.message).toBe("Dear Test, due 1,500 for Dec 2026 (ID S-1).");
      const audit = await testDb.select().from(auditLog).where(eq(auditLog.action, "sms.due_sent"));
      expect(audit.at(-1)?.details).toEqual({
        requested: 3,
        sent: 1,
        failed: 0,
        noPhone: 1,
        noDue: 1,
      });
    } finally {
      await testDb.delete(feeCharges);
    }
  });
});
