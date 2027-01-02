import { describe, expect, it, vi } from "vitest";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// What the guardian's exam schedule page says when the school server did or did not answer.
let loaded = true;
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ ...options, useLoaderData: () => loaded }),
  Link: () => null,
}));
vi.mock("@/components/app/context", () => ({
  usePortalStudent: () => ({ id: "S-1", className: "Grade 4" }),
}));
vi.mock("@/lib/calendar-client", () => ({
  useGuardianCalendar: () => (loaded ? { items: [], notices: [] } : null),
}));
vi.mock("@/lib/exam-store", () => ({
  useExams: (select: (s: { schedules: never[] }) => unknown) => select({ schedules: [] }),
}));
vi.mock("@/lib/exam-snapshot-client", () => ({ refreshGuardianExams: async () => loaded }));

const { Route } = await import("../routes/portal.exams");
const page = () =>
  renderToStaticMarkup(createElement((Route as unknown as { component: ComponentType }).component));

describe("portal exam schedule", () => {
  it("says there is no schedule only when the server answered", () => {
    loaded = true;
    expect(page()).toContain("No exam schedule available");
    loaded = false;
    expect(page()).not.toContain("No exam schedule available");
  });
});
