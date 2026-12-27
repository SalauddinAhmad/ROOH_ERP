import { describe, expect, test } from "vitest";
import { createIdMaker, repairIds } from "./record-ids";

interface Row {
  id: string;
  name: string;
}
interface State {
  seq: number;
  bills: Row[];
  title: string;
}

describe("createIdMaker", () => {
  test("counts up and pads to four digits", () => {
    let state: State = { seq: 100, bills: [], title: "" };
    const nextId = createIdMaker<State>({
      get: () => state,
      set: (change) => {
        state = change(state);
        return true;
      },
    });
    expect([nextId("BL"), nextId("BL"), nextId("PC")]).toEqual(["BL-0101", "BL-0102", "PC-0103"]);
  });
});

describe("repairIds", () => {
  test("a repeated ID gets a new number, the first record keeps its own", () => {
    const fixed = repairIds<State>(
      {
        seq: 100,
        title: "kept",
        bills: [
          { id: "BL-0101", name: "newest" },
          { id: "BL-0101", name: "older" },
          { id: "BL-0001", name: "seed" },
        ],
      },
      ["bills"],
    );
    expect(fixed.bills.map((b) => b.id)).toEqual(["BL-0101", "BL-0102", "BL-0001"]);
    expect(fixed.bills.map((b) => b.name)).toEqual(["newest", "older", "seed"]);
    expect(fixed).toMatchObject({ seq: 102, title: "kept" });
  });
  test("healthy data is unchanged", () => {
    const state: State = { seq: 7, title: "", bills: [{ id: "BL-0007", name: "a" }] };
    expect(repairIds(state, ["bills"])).toEqual(state);
  });
});
