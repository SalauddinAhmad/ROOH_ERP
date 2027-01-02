// Blocks every Store & Operations page shares: the page frame, search, row buttons and the loading
// state of the pages that read from the school server.
import type { ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { ModulePage } from "./ModulePage";
import { inputCls } from "./forms";
import { ServerState } from "./settings-ui";
import { useEmployee } from "@/lib/session";
import { deletionCheck, useHR } from "@/lib/hr-store";
import { refreshOps, useOpsData } from "@/lib/ops-client";
import { useOps } from "@/lib/ops-store";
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
  const e = useHR((s) => s.employees);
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

/**
 * Suppliers for the procurement pages. `list` is what can be chosen now; `all` also holds suppliers
 * saved in this browser before they moved to the server, so older papers still show a name.
 */
export function useSuppliers(): { list: Supplier[]; all: Supplier[]; failed: boolean } {
  const { data, failed } = useOpsData();
  const older = useOps((s) => s.suppliers);
  const list = data?.suppliers ?? [];
  return { list, all: [...list, ...older.filter((o) => !list.some((x) => x.id === o.id))], failed };
}
