// When a screen that shows income, expense, transfer or head rows opens, they are read from the
// school server first. Nothing is shown as fact until that read has answered.
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { entriesRead, loadServerEntries } from "./finance-store";

export function useEntriesLoad() {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const laterReadFailed = useSyncExternalStore(
    entriesRead.subscribe,
    entriesRead.failed,
    () => false,
  );
  const load = useCallback(async () => {
    setState("loading");
    const r = await loadServerEntries();
    setState(r.ok ? "ready" : "failed");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { state: state === "ready" && laterReadFailed ? ("failed" as const) : state, load };
}
