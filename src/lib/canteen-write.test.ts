import { describe, it, expect } from "vitest";
import { writeOnce, type KeyStore } from "./canteen-write";
import type { CanteenResult } from "./canteen.server";

const memory = (): KeyStore => {
  const m = new Map<string, string>();
  return { get: (d) => m.get(d), set: (d, k) => void m.set(d, k), forget: (d) => void m.delete(d) };
};

/** A server that saves one record per key, and can lose its reply. */
function till() {
  const saved = new Map<string, string>();
  let loseReply = false;
  return {
    saved,
    loseNextReply: () => (loseReply = true),
    call: async (key: string): Promise<CanteenResult> => {
      const prior = saved.get(key);
      if (prior) return { ok: true, id: prior, replayed: true };
      saved.set(key, `SALE-${saved.size + 1}`);
      if (loseReply) {
        loseReply = false;
        throw new Error("network");
      }
      return { ok: true, id: saved.get(key)! };
    },
  };
}

let n = 0;
const newKey = () => `key-${++n}`;
const tea = { cart: ["tea"] };

describe("canteen writes", () => {
  it("does not record a retried sale twice, and does not call the retry a new sale", async () => {
    const keys = memory();
    const server = till();
    server.loseNextReply();
    expect((await writeOnce(keys, tea, server.call, newKey)).kind).toBe("unconfirmed");
    const retry = await writeOnce(keys, tea, server.call, newKey);
    expect(retry.kind).toBe("replayed");
    expect(server.saved.size).toBe(1);
  });

  it("records the next genuine sale with the same basket once the cashier submits again", async () => {
    const keys = memory();
    const server = till();
    server.loseNextReply();
    await writeOnce(keys, tea, server.call, newKey);
    await writeOnce(keys, tea, server.call, newKey);
    expect((await writeOnce(keys, tea, server.call, newKey)).kind).toBe("saved");
    expect(server.saved.size).toBe(2);
  });

  it("a double click while the first is still waiting is one write with one answer", async () => {
    const keys = memory();
    const server = till();
    let calls = 0;
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    const slow = async (key: string) => {
      calls++;
      await held;
      return server.call(key);
    };
    const first = writeOnce(keys, tea, slow, newKey);
    const second = writeOnce(keys, tea, slow, newKey);
    release();
    const [a, b] = await Promise.all([first, second]);
    expect([a.kind, b.kind]).toEqual(["saved", "saved"]);
    expect(calls).toBe(1);
    expect(server.saved.size).toBe(1);
    // Once answered, the same basket is a genuine next sale.
    expect((await writeOnce(keys, tea, server.call, newKey)).kind).toBe("saved");
    expect(server.saved.size).toBe(2);
  });

  it("uses a new key after a refusal and for different details", async () => {
    const keys = memory();
    const used: string[] = [];
    const refuse = async (key: string): Promise<CanteenResult> => {
      used.push(key);
      return { ok: false, message: "Open your cash shift first" };
    };
    await writeOnce(keys, tea, refuse, newKey);
    await writeOnce(keys, tea, refuse, newKey);
    await writeOnce(keys, { cart: ["water"] }, refuse, newKey);
    expect(new Set(used).size).toBe(3);
  });
});
