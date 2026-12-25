import { describe, expect, test } from "vitest";
import { parseCsv } from "./csv";

describe("parseCsv", () => {
  test("reads quoted cells, escaped quotes and Windows line ends", () => {
    expect(parseCsv('a,b\r\n"x, y","he said ""hi"""\n')).toEqual([
      ["a", "b"],
      ["x, y", 'he said "hi"'],
    ]);
  });
  test("drops the BOM that Excel adds", () => {
    expect(parseCsv("\uFEFFname\nHamza")).toEqual([["name"], ["Hamza"]]);
  });
  test("the header line decides the separator", () => {
    expect(parseCsv("name\taddress\nHamza\tUttara, Dhaka")).toEqual([
      ["name", "address"],
      ["Hamza", "Uttara, Dhaka"],
    ]);
    expect(parseCsv("name;address\nHamza;Uttara, Dhaka")[1]).toEqual(["Hamza", "Uttara, Dhaka"]);
  });
  test("keeps an empty line so row numbers in messages stay right", () => {
    expect(parseCsv("a,b\n\n1,2")).toHaveLength(3);
  });
});
