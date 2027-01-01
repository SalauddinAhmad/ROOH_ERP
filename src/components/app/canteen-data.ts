// The canteen screens read the server only. A failed read leaves no figures on screen; a failed write
// is reported and never shown as done. How a write is sent is in lib/canteen-write.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadCanteenFn } from "@/lib/canteen.functions";
import { canteenView, type CanteenData } from "@/lib/canteen-view";
import { sessionKeyStore, writeOnce } from "@/lib/canteen-write";
import type { CanteenResult } from "@/lib/canteen.server";

export const CANTEEN_FAILED =
  "Canteen records could not be read from the server. Nothing is shown; check the connection and try again.";

const NOBODY: CanteenData["customers"] = [];

export function useServerCanteen() {
  const [data, setData] = useState<CanteenData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const next = await loadCanteenFn();
      setData(next.ok ? next : null);
      setError(next.ok ? null : next.message);
    } catch {
      setData(null);
      setError(CANTEEN_FAILED);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  const s = useMemo(() => (data ? canteenView(data) : null), [data]);
  return {
    s,
    error,
    reload,
    moneyView: data?.moneyView ?? false,
    customers: data?.customers ?? NOBODY,
  };
}

const keys = sessionKeyStore();

export function useCanteenWrite(reload: () => Promise<unknown>) {
  const [busy, setBusy] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const running = useRef(false);

  /** Returns the result only for something saved now; otherwise null and the reason is shown. */
  const send = useCallback(
    async (details: unknown, call: (key: string) => Promise<CanteenResult>) => {
      if (running.current) return null;
      running.current = true;
      setBusy(true);
      setWriteError(null);
      try {
        const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
        if (out.kind !== "saved") setWriteError(out.message);
        // With no answer the connection may be down, so the screen and what was typed are left alone.
        if (out.kind !== "unconfirmed") await reload();
        return out.kind === "saved" ? out.result : null;
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [reload],
  );
  return { send, busy, writeError, setWriteError };
}
