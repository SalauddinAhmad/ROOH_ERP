import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { useEmployeeCtx } from "./context";
import { permsOf, useHR, type Permission } from "@/lib/hr-store";

/** Shows children only when the signed-in employee has the permission. */
export function RequirePerm({ perm, children }: { perm: Permission; children: ReactNode }) {
  const e = useEmployeeCtx();
  const rolePerms = useHR((s) => s.rolePerms);
  if (!permsOf(e, { rolePerms } as never).includes(perm)) {
    return (
      <div className="mx-auto mt-10 max-w-sm rounded-3xl border bg-card p-8 text-center shadow-soft">
        <ShieldAlert className="mx-auto size-10 text-destructive" />
        <h1 className="mt-4 text-lg font-bold text-primary">No access</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ask a Super Admin to give your role access to this section.</p>
      </div>
    );
  }
  return <>{children}</>;
}
