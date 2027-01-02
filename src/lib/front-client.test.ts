import { describe, expect, it, vi } from "vitest";

// What a Front Office save tells the server about the attachment. All values are made up.
const sent: { file?: unknown; removeFile?: boolean }[] = [];
vi.mock("./front.functions", () => ({
  saveComplaintFn: async ({ data }: { data: (typeof sent)[number] }) => {
    sent.push(data);
    return { ok: true, id: "CP-1" };
  },
  frontDataFn: async () => null,
}));
vi.mock("sonner", () => ({ toast: { error: () => {} } }));

const { front } = await import("./front-client");

const draft = {
  id: "CP-1",
  date: "2026-12-01",
  type: "Technical Issues" as const,
  by: "Test Parent",
  mobile: "01711000009",
  details: "Projector broken",
  status: "Open" as const,
  resolution: "",
};

describe("a saved attachment", () => {
  it("is removed only when the user removed it, not when the form never had one", async () => {
    expect(await front.saveComplaint(draft)).toBeNull();
    // The form's remove button sets the file to null.
    expect(await front.saveComplaint({ ...draft, file: null as unknown as undefined })).toBeNull();
    const kept = { name: "letter.pdf", type: "application/pdf", size: 8, stored: true };
    expect(await front.saveComplaint({ ...draft, file: kept })).toBeNull();
    expect(sent.map((s) => [s.removeFile, s.file])).toEqual([
      [false, undefined],
      [true, undefined],
      [false, undefined],
    ]);
  });
});
