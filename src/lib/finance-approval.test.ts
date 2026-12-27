import { describe, expect, test } from "vitest";
import { approvalCheck } from "./hr-store";
import { SEED_EMPLOYEES, type Employee } from "./staff-data";

const base = SEED_EMPLOYEES[0]!;
const as = (role: Employee["role"]): Employee => ({ ...base, role });

describe("finance approval", () => {
  test("accountant cannot approve", () =>
    expect(approvalCheck(as("accountant"), 100)).not.toBeNull());
  test("head accountant approves within default 25,000 limit", () =>
    expect(approvalCheck(as("head_accountant"), 25000)).toBeNull());
  test("head accountant above limit goes to Chairman", () =>
    expect(approvalCheck(as("head_accountant"), 25001)).toContain("Chairman"));
  test("super admin has no limit", () =>
    expect(approvalCheck(as("super_admin"), 10_000_000)).toBeNull());
});
