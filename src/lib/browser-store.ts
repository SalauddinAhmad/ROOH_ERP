// How every module store keeps its data until the module moves to the school server: one JSON
// document in this browser's localStorage. Business rules stay in the module's own *-store.ts.
import { useSyncExternalStore } from "react";

/** Fired on `window` when the browser refused to save; AppShell tells the user. */
export const SAVE_FAILED_EVENT = "rooh:save-failed";

interface BrowserStoreOptions<S> {
  /** localStorage key. Never rename one: the data saved under the old name would disappear. */
  key: string;
  /** Demo data for a browser that has nothing saved, and defaults for fields added later. */
  seed: () => S;
  /** Upgrades data saved by an older version of the app. */
  migrate?: (saved: S) => S;
  /**
   * For a module the school server owns: the copy lives only as long as the page and starts from the
   * seed. Nothing is read from or written to localStorage, so old browser data is left as it is.
   */
  memoryOnly?: boolean;
}

export interface BrowserStore<S> {
  get: () => S;
  /** Saves the state returned by `change`. Returns false when the browser could not store it. */
  set: (change: (current: S) => S) => boolean;
  /** Like `set`, but keeps the old state and throws when the browser cannot store the new one. */
  setOrThrow: (change: (current: S) => S) => void;
  use: <T>(select: (state: S) => T) => T;
  /** Forget the copy in memory, so the next read sees what another tab has just saved. */
  reload: () => void;
  /** Test helper: forget everything and start from the seed. */
  reset: () => void;
}

export function createBrowserStore<S extends object>(options: BrowserStoreOptions<S>) {
  const { key, seed, migrate, memoryOnly } = options;
  const listeners = new Set<() => void>();
  let state: S | null = null;
  let serverState: S | null = null;
  let watchingTabs = false;
  let changing = false;

  const notify = () => listeners.forEach((listener) => listener());

  // Without this a tab that was already open would save its old copy over another tab's new entries.
  function watchOtherTabs() {
    if (watchingTabs) return;
    watchingTabs = true;
    window.addEventListener?.("storage", (event) => {
      if (event.key !== key && event.key !== null) return;
      state = null;
      notify();
    });
  }

  function read(): S {
    if (memoryOnly) return seed();
    const raw = localStorage.getItem(key);
    if (!raw) return seed();
    try {
      const saved = { ...seed(), ...(JSON.parse(raw) as Partial<S>) };
      return migrate ? migrate(saved) : saved;
    } catch (error) {
      // Keep the unreadable copy: the next save would otherwise overwrite it for good.
      console.error(`[store] ${key} could not be read`, error);
      localStorage.setItem(`${key}:unreadable`, raw);
      return seed();
    }
  }

  function get(): S {
    if (state) return state;
    if (typeof window === "undefined") return getServerState();
    watchOtherTabs();
    try {
      state = read();
    } catch {
      state = seed(); // localStorage is blocked or full
    }
    return state;
  }

  const getServerState = () => (serverState ??= seed());

  /** A save inside another save of the same store would be lost, so it is refused loudly. */
  function apply(change: (current: S) => S): S {
    if (changing) throw new Error(`[store] ${key}: do not save inside another save`);
    const current = get();
    changing = true;
    try {
      return change(current);
    } finally {
      changing = false;
    }
  }

  function set(change: (current: S) => S): boolean {
    state = apply(change);
    let saved = true;
    if (memoryOnly) {
      notify();
      return saved;
    }
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      saved = false; // still usable until the page closes
      if (typeof window !== "undefined") window.dispatchEvent?.(new Event(SAVE_FAILED_EVENT));
    }
    notify();
    return saved;
  }

  function setOrThrow(change: (current: S) => S): void {
    const next = apply(change);
    if (!memoryOnly) localStorage.setItem(key, JSON.stringify(next));
    state = next;
    notify();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function use<T>(select: (state: S) => T): T {
    return select(useSyncExternalStore(subscribe, get, getServerState));
  }

  function reload() {
    if (typeof window !== "undefined") state = null;
  }

  function reset() {
    state = null;
    serverState = null;
    if (typeof localStorage !== "undefined") localStorage.removeItem(key);
    notify();
  }

  return { get, set, setOrThrow, use, reload, reset } satisfies BrowserStore<S>;
}
