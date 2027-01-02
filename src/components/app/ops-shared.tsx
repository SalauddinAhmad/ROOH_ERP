// Blocks every Store & Operations page shares: the page frame, search, row buttons and the loading
// state of the pages that read from the school server.
import type { ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { ModulePage } from "./ModulePage";
import { inputCls } from "./forms";
import { ServerState } from "./settings-ui";
import { useEmployee } from "@/lib/session";
import { deletionCheck } from "@/lib/hr-store";
import { useStaffNames } from "@/lib/staff-names-client";
import { refreshOps, useOpsData } from "@/lib/ops-client";
import type { OpsData, Supplier } from "@/lib/ops-rules";

export function OpsPage(props: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ModulePage
      perm="module.operations"
      section="operations"
      sectionLabel="Store & Operations"
      {...props}
    />
  );
}
export const rmBtn =
  "grid size-11 shrink-0 place-items-center rounded-xl text-destructive hover:bg-destructive/10 disabled:opacity-30";
export const addBtn =
  "inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold text-primary hover:bg-muted";
export function useEmpName() {
  const { staff: e } = useStaffNames();
  return (id: string) => e.find((x) => x.id === id)?.name ?? (id || "—");
}
export function RowActions({
  name,
  onEdit,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const me = useEmployee();
  const removable = !!me && !deletionCheck(me.id);
  return (
    <span className="flex justify-end gap-1">
      <button
        type="button"
        onClick={onEdit}
        className="rounded-full p-2 hover:bg-muted"
        aria-label={`Edit ${name}`}
      >
        <Pencil className="size-4" />
      </button>
      {removable && (
        <button
          type="button"
          onClick={() => {
            if (confirm(`Delete ${name}?`)) onDelete();
          }}
          className="rounded-full p-2 text-destructive hover:bg-destructive/10"
          aria-label={`Delete ${name}`}
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </span>
  );
}
export function Search({ q, setQ }: { q: string; setQ: (v: string) => void }) {
  return (
    <input
      value={q}
      onChange={(e) => setQ(e.target.value.slice(0, 40))}
      placeholder="Search…"
      aria-label="Search"
      className={`${inputCls} w-48`}
    />
  );
}
export const has = (q: string, ...f: (string | number)[]) =>
  f.join(" ").toLowerCase().includes(q.trim().toLowerCase());

/**
 * A page whose records are on the school server. Nothing is listed until the server answers, and a
 * failed load says so. The form the person was filling keeps its values.
 */
export function ServerOpsPage({
  children,
  ...page
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: (data: OpsData) => ReactNode;
}) {
  const { data, failed } = useOpsData();
  return (
    <OpsPage {...page}>
      {data ? children(data) : <ServerState failed={failed} onRetry={() => void refreshOps()} />}
    </OpsPage>
  );
}

/** Suppliers that can be quoted now, from the school server. */
export function useSuppliers(): { list: Supplier[]; loaded: boolean; failed: boolean } {
  const { data, failed } = useOpsData();
  return { list: data?.suppliers ?? [], loaded: data !== null, failed };
}
