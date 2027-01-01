import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { assignableRolesFor } from "./role-grant-rules";
import { ROLE_LABEL } from "./hr-store";
import type { Role } from "./staff-data";
import { defaultStaffRecord } from "./staff-directory-rules";

// Who may give or take over a canteen cashier login, on the server, with every migration applied.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const hr: StaffIdentity = { employeeId: "HRA-001", name: "HR", role: "hr_admin" };
const boss: StaffIdentity = { employeeId: "EMP-101", name: "Admin", role: "super_admin" };
const SUPER_ONLY_GIVE = "Only a Super Admin can give this role";
const SUPER_ONLY_CHANGE = "Only a Super Admin can change this person's role or login";

let accounts: typeof import("./staff-accounts.server");
let directory: typeof import("./staff-directory.server");

const row = async (id: string) =>
  (
    await pg.query<{ role: string; password_hash: string | null }>(
      `SELECT role, password_hash FROM employees WHERE employee_id='${id}'`,
    )
  ).rows[0];

describe("canteen cashier grants", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir)
      .filter((x) => /^\d{4}_.*\.sql$/.test(x))
      .sort()) {
      const text = readFileSync(join(dir, file), "utf8");
      await pg.exec(text.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('HRA-001', 'HR', 'hr_admin', true),
      ('EMP-101', 'Admin', 'super_admin', true),
      ('CSH-001', 'Cashier', 'canteen_cashier', true),
      ('STF-001', 'Staff', 'staff', true)`);
    accounts = await import("./staff-accounts.server");
    directory = await import("./staff-directory.server");
  }, 120_000);

  afterAll(async () => {
    await pg.close();
  });

  it("gives HR only teacher and staff in every selector; Super Admin gets the cashier too", () => {
    const all = Object.keys(ROLE_LABEL) as Role[];
    expect(assignableRolesFor("hr_admin", all)).toEqual(["teacher", "staff"]);
    expect(assignableRolesFor("super_admin", all)).toContain("canteen_cashier");
  });

  it("refuses HR making a cashier by new login, new record or role change", async () => {
    expect(
      await accounts.createStaffAccount(
        { employeeId: "CSH-009", name: "New", role: "canteen_cashier", username: null },
        hr,
      ),
    ).toEqual({ ok: false, message: SUPER_ONLY_CHANGE });
    const record = await directory.createStaffDirectory(
      { ...defaultStaffRecord("CSH-008", "canteen_cashier"), name: "New" },
      hr,
    );
    expect(record).toEqual({ ok: false, message: SUPER_ONLY_GIVE });
    expect(await directory.changeStaffRole("STF-001", "canteen_cashier", hr)).toEqual({
      ok: false,
      message: SUPER_ONLY_GIVE,
    });
    expect((await row("STF-001"))?.role).toBe("staff");
    expect(await row("CSH-009")).toBeUndefined();
    expect(await row("CSH-008")).toBeUndefined();
  });

  it("refuses HR resetting a cashier's password or changing their role, changing nothing", async () => {
    const before = await row("CSH-001");
    expect(await accounts.resetStaffAccountPassword("CSH-001", hr)).toEqual({
      ok: false,
      message: SUPER_ONLY_CHANGE,
    });
    expect((await directory.changeStaffRole("CSH-001", "staff", hr)).ok).toBe(false);
    expect(await row("CSH-001")).toEqual(before);
  });

  it("lets HR switch a cashier off but not back on; a Super Admin can", async () => {
    expect((await directory.setStaffLoginActive("CSH-001", false, hr)).ok).toBe(true);
    expect(await directory.setStaffLoginActive("CSH-001", true, hr)).toEqual({
      ok: false,
      message: SUPER_ONLY_CHANGE,
    });
    expect((await directory.setStaffLoginActive("CSH-001", true, boss)).ok).toBe(true);
  });

  it("lets a Super Admin give the role and reset the password", async () => {
    expect((await directory.changeStaffRole("STF-001", "canteen_cashier", boss)).ok).toBe(true);
    expect((await row("STF-001"))?.role).toBe("canteen_cashier");
    expect((await accounts.resetStaffAccountPassword("CSH-001", boss)).ok).toBe(true);
    expect((await row("CSH-001"))?.password_hash).toMatch(/\S/);
    const made = await accounts.createStaffAccount(
      { employeeId: "CSH-009", name: "New", role: "canteen_cashier", username: null },
      boss,
    );
    expect(made.ok).toBe(true);
  });
});
