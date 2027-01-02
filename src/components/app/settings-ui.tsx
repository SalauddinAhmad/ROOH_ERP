import type { ReactNode } from "react";
import { toast } from "sonner";
import { RequirePerm } from "@/components/app/RequirePerm";

export const sInput =
  "h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none focus:border-brand";
export const sBtn =
  "h-11 w-full rounded-xl bg-brand text-sm font-semibold text-brand-foreground shadow-soft transition active:scale-[0.98]";

export const SettingsGate = ({ children }: { children: ReactNode }) => (
  <RequirePerm perm="module.settings">{children}</RequirePerm>
);

/** Shown while a list from the school server is loading, or when it could not be loaded. */
export function ServerState({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (!failed)
    return (
      <p role="status" className="py-6 text-center text-sm text-muted-foreground">
        Loading from the school server…
      </p>
    );
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      <span>Could not load this from the school server. Nothing is shown until it loads.</span>
      <button type="button" onClick={onRetry} className="font-semibold underline">
        Try again
      </button>
    </div>
  );
}

/** Shows a toast for a store result; returns true on success. */
export function report(err: string | null, ok: string) {
  if (err) {
    toast.error(err);
    return false;
  }
  toast.success(ok);
  return true;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function Table({
  head,
  children,
  empty,
}: {
  head: string[];
  children: ReactNode;
  empty?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            {head.map((h) => (
              <th key={h} className="py-2 pr-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">{children}</tbody>
      </table>
      {empty && <p className="py-6 text-center text-sm text-muted-foreground">Nothing added yet</p>}
    </div>
  );
}
