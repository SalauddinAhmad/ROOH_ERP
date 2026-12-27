// Edits a slice of each employee's pay profile (bank details, salary & allowances) in one table.
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "./ui";
import { EmpCell, HRPage, useStaffFilter } from "./hr-ui";
import { AmountInput, inputCls } from "./forms";
import { useEmployeeCtx } from "./context";
import type { Employee } from "@/lib/staff-data";
import { thisMonth } from "@/lib/dates";
import { grossOf, payroll, profileOf, usePayroll, type ProfileEdit } from "@/lib/payroll-store";
import { taka } from "@/lib/portal-data";

export interface ProfileCol {
  key: keyof ProfileEdit;
  label: string;
  kind: "money" | "text" | "pct" | readonly string[];
}

export function ProfileTable({
  title,
  subtitle,
  cols,
  embedded,
  showGross = false,
}: {
  title: string;
  subtitle: string;
  cols: ProfileCol[];
  embedded?: boolean;
  /** Shows this month's gross salary next to the boxes. It is read-only here. */
  showGross?: boolean;
}) {
  const f = useStaffFilter();
  const body = (
    <>
      <Card>{f.ui}</Card>
      <Card {...(embedded ? { title } : {})}>
        <div className="space-y-2">
          {f.list.map((e) => (
            <Row key={e.id} e={e} cols={cols} showGross={showGross} />
          ))}
          {!f.list.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">No employee matches.</p>
          )}
        </div>
      </Card>
    </>
  );
  return embedded ? (
    body
  ) : (
    <HRPage title={title} subtitle={subtitle}>
      {body}
    </HRPage>
  );
}

function Row({ e, cols, showGross }: { e: Employee; cols: ProfileCol[]; showGross: boolean }) {
  const me = useEmployeeCtx();
  const saved = usePayroll((s) => profileOf(e, s));
  const gross = usePayroll((s) => grossOf(e, thisMonth(), s));
  // Only the boxes that were changed, so a save never writes back an old copy of the others.
  const [edit, setEdit] = useState<ProfileEdit>({});
  const p = { ...saved, ...edit };
  const dirty = cols.some((c) => p[c.key] !== saved[c.key]);
  const save = () => {
    for (const c of cols) {
      const v = p[c.key];
      if (
        (c.kind === "money" || c.kind === "pct") &&
        (typeof v !== "number" || v < 0 || (c.kind === "pct" && v > 100))
      )
        return void toast.error(`${c.label} is not valid`);
    }
    if (
      p.payType === "Bank Account" &&
      cols.some((c) => c.key === "accountNo") &&
      !/^[0-9-]{6,24}$/.test(p.accountNo)
    )
      return void toast.error(`${e.name}: enter a valid account number`);
    const err = payroll.saveProfile(e.id, edit, me.id);
    if (err) return void toast.error(err);
    setEdit({});
    toast.success(`${e.name} saved`);
  };
  return (
    <div className="grid items-end gap-2 rounded-2xl border p-3 lg:grid-cols-[14rem_1fr_auto]">
      <EmpCell e={e} />
      <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {showGross && (
          <div className="space-y-1 text-xs text-muted-foreground">
            Gross salary
            <p className="flex h-11 items-center rounded-xl bg-muted px-3 text-sm font-semibold text-primary">
              {gross ? taka(gross) : "Not set"}
            </p>
          </div>
        )}
        {cols.map((c) => (
          <label key={c.key} className="space-y-1 text-xs text-muted-foreground">
            {c.label}
            {Array.isArray(c.kind) ? (
              <select
                value={String(p[c.key])}
                onChange={(x) => setEdit({ ...edit, [c.key]: x.target.value })}
                className={inputCls}
              >
                {(c.kind as readonly string[]).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : c.kind === "text" ? (
              <input
                value={String(p[c.key])}
                maxLength={60}
                onChange={(x) => setEdit({ ...edit, [c.key]: x.target.value })}
                className={inputCls}
              />
            ) : (
              <AmountInput
                value={Number(p[c.key])}
                onChange={(n) => setEdit({ ...edit, [c.key]: n })}
              />
            )}
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={!dirty}
        onClick={save}
        className="h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground disabled:opacity-40"
      >
        Save
      </button>
    </div>
  );
}
