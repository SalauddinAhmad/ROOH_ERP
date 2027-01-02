import { describe, expect, it, vi } from "vitest";
import { createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// The student record before and after the school server answers about halaqas and clubs.
let spr: object | null = null;
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ ...options, useParams: () => ({ id: "S-1" }) }),
  Link: () => null,
}));
vi.mock("@/components/app/context", () => ({
  useEmployeeCtx: () => ({ id: "emp-1", role: "super_admin" }),
}));
vi.mock("@/components/app/RequirePerm", () => ({
  RequirePerm: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/lib/student-store", async (original) => {
  const real = await original<typeof import("./student-store")>();
  const student = { id: "S-1", name: "Test Student", className: "Grade 4", section: "A" };
  return {
    ...real,
    useStudents: (select: (s: object) => unknown) =>
      select({
        students: [{ ...student, firstName: "Test", lastName: "Student", status: "Active" }],
        applicants: [],
        soldForms: [],
        incidents: [],
        exits: [],
        tcRequests: [],
      }),
  };
});
vi.mock("@/lib/spr-client", () => ({ useStudentSpr: () => spr }));

const { Route } = await import("../routes/staff.student.$id");
const { EMPTY_SPR } = await import("./spr-rules");
const page = () =>
  renderToStaticMarkup(createElement((Route as unknown as { component: ComponentType }).component));
/** The figure on the "Halaqa & clubs" card. */
const card = () =>
  />([^<]*)<\/p><p class="text-xs font-medium">Halaqa &amp; clubs</.exec(page())?.[1];

describe("student record, halaqas and clubs", () => {
  it("shows a count only when the server answered", () => {
    spr = null;
    expect(card()).toBe("—");
    spr = EMPTY_SPR;
    expect(card()).toBe("0");
  });
});
