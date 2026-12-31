import { describe, it, expect } from "vitest";
import { canSeeRequest, type Viewer } from "./workflow-rules";

const base = { requesterId: "EMP-101", approverRole: "CHAIRMAN", payload: {} };
const viewer = (over: Partial<Viewer> & { empId: string }): Viewer => ({
  roles: [],
  dsl: false,
  finance: false,
  ...over,
});

describe("canSeeRequest", () => {
  it("normal records are visible to everyone signed in", () => {
    expect(
      canSeeRequest({ ...base, confidentiality: "normal" }, viewer({ empId: "EMP-999" })),
    ).toBe(true);
  });

  it("restricted_finance is hidden from staff with no finance role or workflow role", () => {
    const r = { ...base, confidentiality: "restricted_finance" };
    expect(canSeeRequest(r, viewer({ empId: "EMP-999" }))).toBe(false);
    expect(canSeeRequest(r, viewer({ empId: "EMP-107", roles: ["TEACHER_X"] }))).toBe(false);
  });

  it("restricted_finance is visible to the requester, the approver, the Chairman, the Accounts Officer and finance app roles", () => {
    const r = { ...base, confidentiality: "restricted_finance" };
    expect(canSeeRequest(r, viewer({ empId: "EMP-101" }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-200", roles: ["CHAIRMAN"] }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-201", roles: ["CHAIRMAN"] }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-202", roles: ["ACCOUNTS_OFFICER"] }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-203", finance: true }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-204", roles: ["CHAIRMAN"] }))).toBe(true);
  });

  it("restricted_finance: a non-approver workflow role is still refused", () => {
    const r = { ...base, confidentiality: "restricted_finance" };
    expect(canSeeRequest(r, viewer({ empId: "EMP-205", roles: ["PRINCIPAL"] }))).toBe(false);
  });

  it("restricted_hr: the staff member it is about sees it; other staff do not", () => {
    const r = { ...base, confidentiality: "restricted_hr", payload: { staffId: "EMP-101" } };
    expect(canSeeRequest(r, viewer({ empId: "EMP-101" }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-107" }))).toBe(false);
    expect(canSeeRequest(r, viewer({ empId: "EMP-103", roles: ["PRINCIPAL"] }))).toBe(true);
  });

  it("restricted_safety: the accused never sees it, even as the requester or DSL", () => {
    const r = { ...base, confidentiality: "restricted_safety", payload: { accusedId: "EMP-101" } };
    expect(canSeeRequest(r, viewer({ empId: "EMP-101", dsl: true }))).toBe(false);
    expect(canSeeRequest(r, viewer({ empId: "EMP-108", dsl: true }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-107" }))).toBe(false);
  });

  it("an unknown confidentiality value fails closed", () => {
    expect(
      canSeeRequest({ ...base, confidentiality: "secret_unknown" }, viewer({ empId: "EMP-101" })),
    ).toBe(false);
  });
});
