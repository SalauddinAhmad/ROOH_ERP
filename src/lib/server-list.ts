// A list the school server holds, kept in memory for this page session only, never in browser storage.
// It is null until the server answers, and null again when a load fails.
import { useEffect, useSyncExternalStore } from "react";

export function createServerList<T>(load: () => Promise<T | null>) {
  let state: { data: T | null; failed: boolean } = { data: null, failed: false };
  const listeners = new Set<() => void>();
  /** Only the answer to the newest request is shown; an older one can arrive later. */
  let newest = 0;
  let mounting: Promise<unknown> | null = null;

  const publish = (next: typeof state) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const get = () => state;

  /** Fetches again. A refused or unreachable server empties the list and marks it failed. */
  async function refresh(): Promise<T | null> {
    const mine = ++newest;
    const data = await load().catch(() => null);
    if (mine === newest) publish({ data, failed: data === null });
    return data;
  }

  return {
    refresh,
    get,
    use(): { data: T | null; failed: boolean } {
      const value = useSyncExternalStore(subscribe, get, get);
      useEffect(() => {
        mounting ??= refresh().finally(() => {
          mounting = null;
        });
      }, []);
      return value;
    },
  };
}
