import { describe, expect, it, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// What the Super Admin home says before the school server has answered about Front Office.
let front: object | null = null;
let leadData: object | null = null;
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => createElement("a", null, children),
}));
vi.mock("@/components/app/context", () => ({
  useEmployeeCtx: () => ({ id: "EMP-1", name: "Test Admin", role: "super_admin" }),
}));
vi.mock("@/lib/front-client", () => ({ useFront: () => front }));
vi.mock("@/lib/lead-client", () => ({
  refreshLeads: async () => null,
  useLeadData: () => ({ data: leadData, failed: false }),
}));
let entries: "loading" | "ready" = "loading";
vi.mock("@/lib/finance-entries-client", () => ({
  useEntriesLoad: () => ({ state: entries, load: async () => {} }),
}));
vi.mock("@/lib/calendar-client", () => ({
  KIND_STYLE: Object.fromEntries(
    ["Holiday", "Exam", "Event", "Tour", "Meeting"].map((k) => [k, { dot: "", soft: "" }]),
  ),
  useCalendarItems: () => ({ items: [], loaded: false }),
}));
vi.mock("@/components/app/workflow-overview-ui", () => ({ ChairmanPanels: () => null }));

const { AdminDashboard } = await import("../components/app/AdminDashboard");
const page = () => renderToStaticMarkup(createElement(AdminDashboard));

describe("dashboard attention list", () => {
  it("does not say everything is up to date until complaints, leads and money entries are known", () => {
    front = null;
    expect(page()).not.toContain("Everything is up to date");
    front = { complaints: [], events: [] };
    expect(page()).not.toContain("Everything is up to date");
    leadData = { leads: [], staff: [] };
    expect(page()).not.toContain("Everything is up to date");
    expect(page()).not.toContain("No transactions yet");
    entries = "ready";
    expect(page()).toContain("Everything is up to date");
    expect(page()).toContain("No transactions yet");
  });
});
