import { describe, expect, it } from "vitest";
import { capacityProblem, routeProblem, seatProblem } from "./transport-rules";

const route = {
  name: "Route 1",
  description: "",
  start: "A",
  end: "B",
  pickup: "07:00",
  drop: "14:00",
  supervisorId: "",
  checkpoints: [],
  capacity: 30,
};

describe("transport rules", () => {
  it("needs a name, both addresses, both times and at least one seat", () => {
    expect(routeProblem(route)).toBeNull();
    expect(routeProblem({ ...route, end: " " })).toMatch(/start and end address/);
    expect(routeProblem({ ...route, pickup: "25:00" })).toMatch(/time are required/);
    expect(routeProblem({ ...route, capacity: 0 })).toMatch(/more than 0/);
  });

  it("fills to the capacity and no further", () => {
    expect(seatProblem(29, 30)).toBeNull();
    expect(seatProblem(30, 30)).toBe("This route is full");
    expect(capacityProblem(12, 12)).toBeNull();
    expect(capacityProblem(12, 11)).toMatch(/^12 people/);
  });
});
