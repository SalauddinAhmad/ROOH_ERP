import { createFileRoute } from "@tanstack/react-router";
import { Fragment } from "react";
import { Lock } from "lucide-react";
import { Card, PageHeader } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { Switch } from "@/components/ui/switch";
import { PERMISSIONS, ROLE_LABEL, hr, useHR } from "@/lib/hr-store";
import type { Role } from "@/lib/staff-data";

export const Route = createFileRoute("/staff/roles")({
  head: () => ({ meta: [{ title: "Roles & Access — ROOH Staff Workspace" }] }),
  component: () => (
    <RequirePerm perm="roles.manage">
      <Roles />
    </RequirePerm>
  ),
});

const ROLES: Role[] = [
  "super_admin",
  "hr_admin",
  "teacher",
  "head_accountant",
  "accountant",
  "canteen_cashier",
  "staff",
];

function Roles() {
  const rolePerms = useHR((s) => s.rolePerms);
  const employees = useHR((s) => s.employees);
  const limit = useHR((s) => s.financeLimit);
  const groups = [...new Set(PERMISSIONS.map((p) => p.group))];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Roles & access"
        subtitle="Choose what each role can see and do. Super Admin always has full access."
      />
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-7">
        {ROLES.map((r) => (
          <div key={r} className="rounded-2xl border bg-card p-4 shadow-soft">
            <p className="text-xs text-muted-foreground">{ROLE_LABEL[r]}</p>
            <p className="mt-1 text-2xl font-bold text-primary">
              {employees.filter((e) => e.role === r).length}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {r === "super_admin" ? "All permissions" : `${rolePerms[r].length} permissions`}
            </p>
          </div>
        ))}
      </section>
      <Card title="Finance approval limit">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted-foreground">
            Anyone with "Approve finance entries" (e.g. Senior Head Accountant) may approve up to
          </span>
          <span className="flex items-center gap-1 font-semibold text-primary">
            ৳
            <input
              type="number"
              min={0}
              step={1000}
              value={limit}
              onChange={(e) => hr.setFinanceLimit(Number(e.target.value))}
              aria-label="Finance approval limit"
              className="h-10 w-32 rounded-xl border bg-background px-3 text-sm"
            />
          </span>
          <span className="text-muted-foreground">
            — larger entries need the Chairman (Super Admin). Entries can never be approved by the
            person who made them.
          </span>
        </div>
      </Card>
      <Card>
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[620px] text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="py-2 text-left font-medium">Permission</th>
                {ROLES.map((r) => (
                  <th key={r} className="w-28 font-medium">
                    {ROLE_LABEL[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <Fragment key={g}>
                  <tr>
                    <td
                      colSpan={8}
                      className="pt-5 pb-1 text-[11px] font-semibold tracking-wide text-brand uppercase"
                    >
                      {g}
                    </td>
                  </tr>
                  {PERMISSIONS.filter((p) => p.group === g).map((p) => (
                    <tr key={p.key} className="border-t">
                      <td className="py-3">{p.label}</td>
                      {ROLES.map((r) => (
                        <td key={r} className="text-center">
                          {r === "super_admin" ? (
                            <Lock className="mx-auto size-4 text-muted-foreground" />
                          ) : (
                            <Switch
                              checked={rolePerms[r].includes(p.key)}
                              onCheckedChange={(on) => hr.setRolePerm(r, p.key, on)}
                              aria-label={`${p.label} for ${ROLE_LABEL[r]}`}
                            />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
