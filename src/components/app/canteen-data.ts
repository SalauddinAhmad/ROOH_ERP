// The canteen screens read the server only. A failed read leaves no figures on screen; a failed write
// is reported and never shown as done. Each write carries a key that stays the same until it succeeds
// or the details change, so a double click or a retry cannot record it twice.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadCanteenFn } from "@/lib/canteen.functions";
import { canteenView, type CanteenData } from "@/lib/canteen-view";
import { useCanteen, getCanteen, type CanteenState } from "@/lib/canteen-store";
import type { CanteenResult } from "@/lib/canteen.server";

export const CANTEEN_FAILED =
  "Canteen records could not be read from the server. Nothing is shown; check the connection and try again.";
export const WRITE_UNCONFIRMED =
  "The server did not confirm this. Check the register before doing it again; sending the same details from this screen will not record it twice.";

export function useServerCanteen() {
  const shifts = useCanteen((x) => x.shifts);
  const [loaded, setLoaded] = useState<{ data: CanteenData; offset: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Reads again and returns the fresh view, or null when the read failed. */
  const reload = useCallback(async (): Promise<CanteenState | null> => {
    try {
      const data = await loadCanteenFn();
      if (!data.ok) {
        setLoaded(null);
        setError(data.message);
        return null;
      }
      const offset = Date.parse(data.serverNow) - Date.now();
      setLoaded({ data, offset });
      setError(null);
      return canteenView(data, getCanteen().shifts, offset);
    } catch {
      setLoaded(null);
      setError(CANTEEN_FAILED);
      return null;
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const s = useMemo(
    () => (loaded ? canteenView(loaded.data, shifts, loaded.offset) : null),
    [loaded, shifts],
  );
  return { s, error, reload, moneyView: loaded?.data.moneyView ?? false };
}

export function useCanteenWrite(reload: () => Promise<unknown>) {
  const [busy, setBusy] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const running = useRef(false);
  const pending = useRef<{ details: string; key: string } | null>(null);

  /** Returns the confirmed result, or null when nothing was confirmed. */
  const send = useCallback(
    async (details: unknown, call: (key: string) => Promise<CanteenResult>) => {
      if (running.current) return null;
      running.current = true;
      setBusy(true);
      setWriteError(null);
      const text = JSON.stringify(details);
      if (pending.current?.details !== text)
        pending.current = { details: text, key: crypto.randomUUID() };
      try {
        const r = await call(pending.current.key);
        if (!r.ok) {
          setWriteError(r.message);
          return null;
        }
        pending.current = null;
        await reload();
        return r;
      } catch {
        setWriteError(WRITE_UNCONFIRMED);
        return null;
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [reload],
  );
  return { send, busy, writeError, setWriteError };
}
