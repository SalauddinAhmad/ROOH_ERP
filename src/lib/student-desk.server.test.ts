import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Real SQL on an in-memory PostgreSQL with every committed migration applied.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const maker: StaffIdentity = { employeeId: "EMP-000", name: "Admin", role: "super_admin" };
const checker: StaffIdentity = { employeeId: "EMP-A2", name: "Second", role: "super_admin" };
const accountant: StaffIdentity = { employeeId: "EMP-AC", name: "Accounts", role: "accountant" };

const desk = await import("./student-desk.server");

beforeAll(async () => {
  const dir = join(process.cwd(), "drizzle");
  for (const file of readdirSync(dir)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort()) {
    await pg.exec(
      readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
    );
  }
  await pg.query(
    `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'),('EMP-A2','Second','super_admin'),('EMP-AC','Accounts','accountant')`,
  );
  await pg.query(
    `INSERT INTO branches (id, name) VALUES ('BR-1','Uttara') ON CONFLICT (id) DO NOTHING`,
  );
  await pg.query(
    `INSERT INTO students (student_id, name, class_name, section, branch_id, status, profile) VALUES
      ('S-100','Rahim','Class 4','A','BR-1','Active','{"house":"Al-Fajr","status":"Active"}'),
      ('S-101','Karim','Class 4','A','BR-1','Active','{"house":"","status":"Active"}')`,
  );
}, 60_000);
afterAll(async () => {
  await pg.close();
});

const exitInput = (studentId: string) => ({
  studentId,
  exitDate: "2026-12-31",
  reason: "Family moving abroad",
  feedback: "",
});

async function statusOf(studentId: string): Promise<string> {
  const r = await pg.query<{ status: string }>(
    `SELECT status FROM students WHERE student_id = $1`,
    [studentId],
  );
  return r.rows[0]!.status;
}

describe("the desk is for the students module only", () => {
  it("an accountant gets no desk data and cannot request an exit", async () => {
    expect(await desk.loadStudentDesk(accountant)).toBeNull();
    expect(await desk.requestExit(exitInput("S-101"), accountant)).toMatchObject({ ok: false });
  });

  it("a super admin gets the desk snapshot", async () => {
    const snap = await desk.loadStudentDesk(maker);
    expect(snap).not.toBeNull();
    expect(Array.isArray(snap!.exits)).toBe(true);
  });
});

describe("leaving the school", () => {
  it("refuses a second pending exit for the same student", async () => {
    expect((await desk.requestExit(exitInput("S-101"), maker)).ok).toBe(true);
    expect(await desk.requestExit(exitInput("S-101"), checker)).toEqual({
      ok: false,
      message: "An exit request is already pending for this student",
    });
  });

  it("the person who asked cannot approve their own exit", async () => {
    const pending = (
      await pg.query<{ id: string }>(
        `SELECT id FROM student_exits WHERE student_id = 'S-101' AND status = 'Pending'`,
      )
    ).rows[0]!;
    expect(await desk.decideExit(pending.id, "Approved", maker)).toEqual({
      ok: false,
      message: "The person who asked for this exit cannot approve it",
    });
    expect(await statusOf("S-101")).toBe("Active");
  });

  it("approval by another person makes the student Alumni, and a decision is made once", async () => {
    const pending = (
      await pg.query<{ id: string }>(
        `SELECT id FROM student_exits WHERE student_id = 'S-101' AND status = 'Pending'`,
      )
    ).rows[0]!;
    expect((await desk.decideExit(pending.id, "Approved", checker)).ok).toBe(true);
    expect(await statusOf("S-101")).toBe("Alumni");
    const profile = (
      await pg.query<{ profile: { status: string } }>(
        `SELECT profile FROM students WHERE student_id = 'S-101'`,
      )
    ).rows[0]!.profile;
    expect(profile.status).toBe("Alumni");
    expect(await desk.decideExit(pending.id, "Rejected", checker)).toEqual({
      ok: false,
      message: "This request is already decided",
    });
  });

  it("a refused exit leaves the student Active", async () => {
    await pg.query(`UPDATE students SET status = 'Active' WHERE student_id = 'S-100'`);
    expect((await desk.requestExit(exitInput("S-100"), maker)).ok).toBe(true);
    const pending = (
      await pg.query<{ id: string }>(
        `SELECT id FROM student_exits WHERE student_id = 'S-100' AND status = 'Pending'`,
      )
    ).rows[0]!;
    expect((await desk.decideExit(pending.id, "Rejected", checker)).ok).toBe(true);
    expect(await statusOf("S-100")).toBe("Active");
  });

  it("an unknown student is refused", async () => {
    expect(await desk.requestExit(exitInput("S-404"), maker)).toEqual({
      ok: false,
      message: "Student not found",
    });
  });
});

describe("transfer certificates", () => {
  it("an approved TC gets the next number of the year, and the requester cannot approve it", async () => {
    await pg.query(`UPDATE students SET status = 'Active' WHERE student_id = 'S-100'`);
    expect((await desk.requestTc({ studentId: "S-100", reason: "Moving" }, maker)).ok).toBe(true);
    const req = (
      await pg.query<{ id: string }>(
        `SELECT id FROM tc_requests WHERE student_id = 'S-100' AND status = 'Pending'`,
      )
    ).rows[0]!;
    expect((await desk.decideTc(req.id, "Approved", maker)).ok).toBe(false);
    expect((await desk.decideTc(req.id, "Approved", checker)).ok).toBe(true);
    const row = (
      await pg.query<{ cert_no: string; status: string }>(
        `SELECT cert_no, status FROM tc_requests WHERE id = $1`,
        [req.id],
      )
    ).rows[0]!;
    expect(row.status).toBe("Approved");
    expect(row.cert_no).toMatch(/^TC-\d{4}-001$/);
  });

  it("a second approval in the same year gets the next number", async () => {
    await pg.query(
      `INSERT INTO students (student_id, name, status, profile) VALUES ('S-102','Nadia','Active','{}')`,
    );
    expect((await desk.requestTc({ studentId: "S-102", reason: "Moving" }, maker)).ok).toBe(true);
    const req = (
      await pg.query<{ id: string }>(
        `SELECT id FROM tc_requests WHERE student_id = 'S-102' AND status = 'Pending'`,
      )
    ).rows[0]!;
    expect((await desk.decideTc(req.id, "Approved", checker)).ok).toBe(true);
    const cert = (
      await pg.query<{ cert_no: string }>(`SELECT cert_no FROM tc_requests WHERE id = $1`, [req.id])
    ).rows[0]!.cert_no;
    expect(cert).toMatch(/^TC-\d{4}-002$/);
  });
});

describe("houses", () => {
  it("refuses a duplicate house name", async () => {
    expect((await desk.addHouse("Al-Noor", maker)).ok).toBe(true);
    expect(await desk.addHouse("Al-Noor", maker)).toEqual({
      ok: false,
      message: "This house already exists",
    });
  });

  it("a house with an active student cannot be removed; an empty one can", async () => {
    // S-100 is Active and has house Al-Fajr in the seed.
    await pg.query(
      `INSERT INTO school_houses (id, name, approved) VALUES ('HS-FAJR','Al-Fajr',true)`,
    );
    expect(await desk.removeHouse("HS-FAJR", maker)).toEqual({
      ok: false,
      message: "Students are in this house",
    });
    const [h] = (
      await pg.query<{ id: string }>(`SELECT id FROM school_houses WHERE name = 'Al-Noor'`)
    ).rows;
    expect(await desk.removeHouse(h!.id, maker)).toEqual({ ok: true, id: h!.id });
  });

  it("a house is approved by a super admin and an archived house is not listed", async () => {
    const added = await desk.addHouse("Al-Huda", maker);
    if (!added.ok || !added.id) throw new Error("setup failed");
    expect((await desk.approveHouse(added.id, checker)).ok).toBe(true);
    const snap = await desk.loadStudentDesk(maker);
    expect(snap!.houses.find((h) => h["name"] === "Al-Huda")).toMatchObject({ approved: true });
    expect((await desk.removeHouse(added.id, checker)).ok).toBe(true);
    const after = await desk.loadStudentDesk(maker);
    expect(after!.houses.some((h) => h["name"] === "Al-Huda")).toBe(false);
  });
});

describe("sold forms and incidents", () => {
  const form = {
    formNo: "F-2026-0001",
    branchId: "BR-1",
    soldDate: "2026-12-01",
    price: 1500,
    paymentMode: "Cash",
    record: { firstName: "Test" },
  };

  it("refuses a form number that is already used", async () => {
    expect((await desk.addSoldForm(form, maker)).ok).toBe(true);
    expect(await desk.addSoldForm(form, maker)).toEqual({
      ok: false,
      message: "This form number is already used",
    });
  });

  it("records an incident against a known student", async () => {
    const res = await desk.addIncident(
      {
        studentId: "S-100",
        incidentDate: "2026-12-02",
        title: "Late to class",
        description: "Came after the bell",
        action: "Warning given",
        file: null,
      },
      maker,
    );
    expect(res.ok).toBe(true);
    const snap = await desk.loadStudentDesk(maker);
    expect(snap!.incidents.some((i) => i["title"] === "Late to class")).toBe(true);
  });

  it("an accountant cannot record an incident", async () => {
    expect(
      (
        await desk.addIncident(
          {
            studentId: "S-100",
            incidentDate: "2026-12-02",
            title: "x",
            description: "",
            action: "",
            file: null,
          },
          accountant,
        )
      ).ok,
    ).toBe(false);
  });
});

describe("certificate wording", () => {
  it("saves the wording once and replaces it on the next save", async () => {
    const first = {
      title: "Certificate",
      body: "This is to certify",
      sign1: "Principal",
      sign2: "Head",
    };
    expect((await desk.saveCertSettings(first, maker)).ok).toBe(true);
    expect((await desk.saveCertSettings({ ...first, title: "Testimonial" }, maker)).ok).toBe(true);
    const snap = await desk.loadStudentDesk(maker);
    expect(snap!.cert).toMatchObject({ title: "Testimonial" });
  });
});
