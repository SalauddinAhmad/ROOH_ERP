import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAVE_FAILED_EVENT, createBrowserStore } from "./browser-store";

interface Demo {
  entries: string[];
  note: string;
}
const seed = (): Demo => ({ entries: ["seed"], note: "" });

let saved: Map<string, string>;
let win: EventTarget;
const otherTabSaves = (key: string, value: Demo) => {
  saved.set(key, JSON.stringify(value));
  win.dispatchEvent(Object.assign(new Event("storage"), { key }));
};

beforeEach(() => {
  saved = new Map();
  win = new EventTarget();
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

const blockSaving = () =>
  vi.spyOn(localStorage, "setItem").mockImplementation(() => {
    throw new Error("QuotaExceededError");
  });

describe("browser store", () => {
  it("fills fields that older saved data does not have", () => {
    saved.set("demo", JSON.stringify({ entries: ["old"] }));
    expect(createBrowserStore({ key: "demo", seed }).get()).toEqual({ entries: ["old"], note: "" });
  });

  it("upgrades saved data, but not the seed", () => {
    const migrate = (s: Demo) => ({ ...s, note: "upgraded" });
    expect(createBrowserStore({ key: "demo", seed, migrate }).get().note).toBe("");
    saved.set("demo", JSON.stringify(seed()));
    expect(createBrowserStore({ key: "demo", seed, migrate }).get().note).toBe("upgraded");
  });

  it("keeps entries saved by another tab instead of overwriting them", () => {
    const store = createBrowserStore({ key: "demo", seed });
    store.get();
    otherTabSaves("demo", { entries: ["seed", "other tab"], note: "" });
    store.set((s) => ({ ...s, entries: [...s.entries, "this tab"] }));
    expect(JSON.parse(saved.get("demo")!).entries).toEqual(["seed", "other tab", "this tab"]);
  });

  it("keeps a copy of data it cannot read", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    saved.set("demo", "{broken");
    const store = createBrowserStore({ key: "demo", seed });
    store.set((s) => ({ ...s, note: "new" }));
    expect(saved.get("demo:unreadable")).toBe("{broken");
  });

  it("says so when the browser is full: set keeps going, setOrThrow changes nothing", () => {
    const warned = vi.fn();
    win.addEventListener(SAVE_FAILED_EVENT, warned);
    const store = createBrowserStore({ key: "demo", seed });
    blockSaving();
    expect(() => store.setOrThrow((s) => ({ ...s, note: "a" }))).toThrow();
    expect(store.get().note).toBe("");
    expect(store.set((s) => ({ ...s, note: "b" }))).toBe(false);
    expect(store.get().note).toBe("b");
    expect(warned).toHaveBeenCalledTimes(1);
  });

  it("refuses a save inside another save, which would lose one of them", () => {
    const store = createBrowserStore({ key: "demo", seed });
    const nested = () =>
      store.set((s) => {
        store.set((x) => ({ ...x, note: "inner" }));
        return s;
      });
    expect(nested).toThrow(/inside another save/);
    store.set((s) => ({ ...s, note: "next" }));
    expect(store.get().note).toBe("next");
  });
  it("starts again from the seed after reset", () => {
    const store = createBrowserStore({ key: "demo", seed });
    store.set((s) => ({ ...s, note: "x" }));
    store.reset();
    expect(store.get()).toEqual(seed());
  });
});
