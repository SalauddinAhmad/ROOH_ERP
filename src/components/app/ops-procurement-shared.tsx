// Blocks the procurement pages share: the loading state and who may decide. The server checks every
// decision again (ops-procurement.server.ts).
import { ServerState, report } from "./settings-ui";
import { useSuppliers } from "./ops-shared";
import { serverPermsOf } from "@/lib/hr-store";
import { useEmployee } from "@/lib/session";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";
import { isFinalApprover } from "@/lib/finance-store";
import { refreshOps } from "@/lib/ops-client";
import { refreshProcurement, useProcurement } from "@/lib/ops-procurement-client";
import type { ProcurementData } from "@/lib/ops-rules";
import { inputCls } from "./forms";
import { lbl } from "./finance-ui";

const NONE: ProcurementData = { requisitions: [], cs: [], pos: [], frs: [] };

/**
 * The papers and supplier names from the school server. Until both have loaded the page shows
 * `pending` in place of its lists, so an empty table always means there is nothing.
 */
export function useProcurementPage() {
  const papers = useProcurement();
  const suppliers = useSuppliers();
  const ready = papers.data !== null && suppliers.loaded;
  const retry = () => {
    void refreshProcurement();
    void refreshOps();
  };
  return {
    data: papers.data ?? NONE,
    suppliers: suppliers.list,
    supplierName: (id: string) => suppliers.list.find((s) => s.id === id)?.name ?? id,
    pending: ready ? null : (
      <ServerState failed={papers.failed || suppliers.failed} onRetry={retry} />
    ),
  };
}

/** Requisitions, comparative statements and fund requisitions are the Chairman's decision. */
export function useMayDecide() {
  const me = useEmployee();
  return (byId: string, kind: "paper" | "payment" = "paper") =>
    !!me &&
    byId !== me.id &&
    (kind === "paper"
      ? isFinalApprover(me.role)
      : serverPermsOf(me.role).includes("finance.approve"));
}

/** Shows the server's answer as a toast. Success is only said after the server saved. */
export const decided = async (work: Promise<string | null>, done: string) =>
  report(await work, done);

/** The paper's date is the day the server records it. */
export function ServerDate({ label }: { label: string }) {
  return (
    <label className={lbl}>
      {label}
      <input readOnly value={fmtDate(today())} className={`${inputCls} bg-muted`} />
    </label>
  );
}
