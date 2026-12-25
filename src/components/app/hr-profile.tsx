// Edits a slice of each employee's pay profile (bank details, salary & allowances) in one table.
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "./ui";
import { EmpCell, HRPage, useStaffFilter } from "./hr-ui";
import { inputCls } from "./forms";
import type { Employee } from "@/lib/staff-data";
import { payroll, profileOf, usePayroll, type PayProfile } from "@/lib/payroll-store";

export interface ProfileCol {
  key: keyof PayProfile;
  label: string;
  kind: "money" | "text" | "pct" | readonly string[];
}

export function ProfileTable({
  title,
  subtitle,
  cols,
  embedded,
}: {
  title: string;
  subtitle: string;
  cols: ProfileCol[];
  embedded?: boolean;
}) {
  const f = useStaffFilter();
  const body = (
    <>
      <Card>{f.ui}</Card>
      <Card {...(embedded ? { title } : {})}>
        <div className="space-y-2">
          {f.list.map((e) => (
            <Row key={e.id} e={e} cols={cols} />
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

function Row({ e, cols }: { e: Employee; cols: ProfileCol[] }) {
  const saved = usePayroll((s) => profileOf(e, s));
  const [p, setP] = useState<PayProfile>(saved);
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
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
    payroll.saveProfile(e.id, p);
    toast.success(`${e.name} saved`);
  };
  return (
    <div className="grid items-end gap-2 rounded-2xl border p-3 lg:grid-cols-[14rem_1fr_auto]">
      <EmpCell e={e} />
      <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {cols.map((c) => (
          <label key={c.key} className="space-y-1 text-xs text-muted-foreground">
            {c.label}
            {Array.isArray(c.kind) ? (
              <select
                value={String(p[c.key])}
                onChange={(x) => setP({ ...p, [c.key]: x.target.value })}
                className={inputCls}
              >
                {(c.kind as readonly string[]).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input
                inputMode={c.kind === "text" ? "text" : "numeric"}
                value={String(p[c.key])}
                maxLength={60}
                onChange={(x) =>
                  setP({
                    ...p,
                    [c.key]:
                      c.kind === "text"
                        ? x.target.value
                        : Number(x.target.value.replace(/\D/g, "")) || 0,
                  })
                }
                className={inputCls}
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
