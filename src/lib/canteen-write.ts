// How a canteen screen sends one write without recording it twice and without losing a real one.
// A key is kept until the server answers. If a later attempt with the same details turns out to have
// been saved already, that is said plainly and is never shown as a new success; the next attempt
// then uses a new key, so a genuine second transaction still goes through.
import type { CanteenResult } from "./canteen.server";

export const WRITE_UNCONFIRMED =
  "The server did not confirm this. Check the register before doing it again.";

export const alreadyRecorded = (id: string) =>
  `Nothing new was recorded: this was already saved earlier (${id}). Check the register; if this is a new transaction, submit it once more.`;

export interface KeyStore {
  get(details: string): string | undefined;
  set(details: string, key: string): void;
  forget(details: string): void;
}

export type WriteOutcome =
  | { kind: "saved"; result: Extract<CanteenResult, { ok: true }> }
  | { kind: "refused" | "replayed" | "unconfirmed"; message: string };

/** Writes still waiting for an answer, per key store and details. */
const inFlight = new WeakMap<KeyStore, Map<string, Promise<WriteOutcome>>>();

/**
 * A second call with the same details while the first is still waiting (a double click) is the same
 * write: both get the first one's answer and the server is asked once.
 */
export function writeOnce(
  keys: KeyStore,
  details: unknown,
  call: (key: string) => Promise<CanteenResult>,
  newKey: () => string,
): Promise<WriteOutcome> {
  const text = JSON.stringify(details);
  const waiting = inFlight.get(keys) ?? new Map<string, Promise<WriteOutcome>>();
  inFlight.set(keys, waiting);
  const running = waiting.get(text);
  if (running) return running;
  const attempt = send(keys, text, call, newKey).finally(() => waiting.delete(text));
  waiting.set(text, attempt);
  return attempt;
}

async function send(
  keys: KeyStore,
  text: string,
  call: (key: string) => Promise<CanteenResult>,
  newKey: () => string,
): Promise<WriteOutcome> {
  const key = keys.get(text) ?? newKey();
  keys.set(text, key);
  let r: CanteenResult;
  try {
    r = await call(key);
  } catch {
    return { kind: "unconfirmed", message: WRITE_UNCONFIRMED };
  }
  keys.forget(text);
  if (!r.ok) return { kind: "refused", message: r.message };
  if (r.replayed) return { kind: "replayed", message: alreadyRecorded(r.id ?? "earlier") };
  return { kind: "saved", result: r };
}

const STORAGE = "rooh-canteen-unconfirmed";

/** Keys survive moving between pages and reloading the tab, so a lost reply can still be matched. */
export function sessionKeyStore(): KeyStore {
  let memory: Record<string, string> = {};
  const read = () => {
    try {
      memory = JSON.parse(sessionStorage.getItem(STORAGE) ?? "{}") as Record<string, string>;
    } catch {
      // No session storage: the in-memory copy still covers this page.
    }
    return memory;
  };
  const write = (next: Record<string, string>) => {
    memory = next;
    try {
      sessionStorage.setItem(STORAGE, JSON.stringify(next));
    } catch {
      // As above.
    }
  };
  return {
    get: (details) => read()[details],
    set: (details, key) => write({ ...read(), [details]: key }),
    forget: (details) => {
      const next = { ...read() };
      delete next[details];
      write(next);
    },
  };
}
