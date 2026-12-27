import { describe, expect, it } from "vitest";
import { archiveRow, type WithArchive } from "./archive";
import { today } from "./dates";

interface State extends WithArchive {
  visitors: { id: string; name: string }[];
}
const state: State = {
  visitors: [
    { id: "V-1", name: "Karim" },
    { id: "V-2", name: "Salma" },
  ],
};

describe("archiveRow", () => {
  it("takes the row out of the list and keeps it in the archive", () => {
    const next = archiveRow(state, "visitors", "V-1");
    expect(next.visitors.map((v) => v.id)).toEqual(["V-2"]);
    expect(next.archive).toEqual([
      { list: "visitors", archivedOn: today(), row: { id: "V-1", name: "Karim" } },
    ]);
  });
  it("changes nothing for an unknown ID", () => {
    expect(archiveRow(state, "visitors", "V-9")).toBe(state);
  });
});
