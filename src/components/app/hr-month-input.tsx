// Per-month inputs for each employee: overtime hours, or adjustments + festival bonus.
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "./ui";
import { EmpCell, HRPage, MonthSelect, useMonth, useStaffFilter } from "./hr-ui";
import { inputCls } from "./forms";
import type { Employee } from "@/lib/staff-data";
import { pKey, payroll, usePayroll } from "@/lib/payroll-store";
import { taka } from "@/lib/portal-data";

export function MonthInputTable({
  title,
  subtitle,
  field,
}: {
  title: string;
  subtitle: string;
  field: "overtime" | "adjustment";
  label: string;
}) {
  const f = useStaffFilter();
  const [month, setMonth] = useMonth();
  const locked = usePayroll((s) => Boolean(s.runs[month]?.submitted));
  return (
    <HRPage title={title} subtitle={subtitle}>
      <Card>
        <div className="space-y-2">
          <MonthSelect value={month} onChange={setMonth} />
          {f.ui}
        </div>
      </Card>
      {locked && (
        <p className="rounded-2xl bg-muted p-4 text-sm">
          Salary for this month is already submitted, so changes are locked.
        </p>
      )}
      <Card>
        <div className="space-y-2">
          {f.list.map((e) =>
            field === "overtime" ? (
              <OtRow key={`${e.id}-${month}`} e={e} month={month} locked={locked} />
            ) : (
              <AdjRow key={`${e.id}-${month}`} e={e} month={month} locked={locked} />
            ),
          )}
        </div>
      </Card>
    </HRPage>
  );
}

const num = (v: string) => Number(v.replace(/[^\d.]/g, "")) || 0;
const btn =
  "h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground disabled:opacity-40";

function OtRow({ e, month, locked }: { e: Employee; month: string; locked: boolean }) {
  const s = usePayroll((x) => x);
  const [h, setH] = useState(String(s.overtime[pKey(e.id, month)] ?? 0));
  const save = () => {
    const n = num(h);
    if (n > 120) return void toast.error("Overtime cannot be more than 120 hours a month");
    payroll.setOvertime(e.id, month, n);
    toast.success(`${e.name}: ${n} h saved`);
  };
  return (
    <div className="grid items-end gap-2 rounded-2xl border p-3 sm:grid-cols-[1fr_8rem_8rem_auto]">
      <EmpCell e={e} />
      <label className="space-y-1 text-xs text-muted-foreground">
        Hours
        <input
          inputMode="decimal"
          value={h}
          disabled={locked}
          onChange={(x) => setH(x.target.value.slice(0, 5))}
          className={inputCls}
        />
      </label>
      <p className="pb-3 text-sm font-semibold text-primary">
        {taka(Math.round(num(h) * s.otRate))}
      </p>
      <button type="button" disabled={locked} onClick={save} className={btn}>
        Save
      </button>
    </div>
  );
}

function AdjRow({ e, month, locked }: { e: Employee; month: string; locked: boolean }) {
  const s = usePayroll((x) => x);
  const a = s.adjustments[pKey(e.id, month)];
  const [add, setAdd] = useState(String(a?.add ?? 0)),
    [ded, setDed] = useState(String(a?.deduct ?? 0)),
    [note, setNote] = useState(a?.note ?? ""),
    [fest, setFest] = useState(String(s.festival[pKey(e.id, month)] ?? 0));
  const save = () => {
    payroll.setAdjustment(e.id, month, {
      add: num(add),
      deduct: num(ded),
      note: note.slice(0, 120),
    });
    payroll.setFestival(e.id, month, num(fest));
    toast.success(`${e.name} saved`);
  };
  return (
    <div className="grid items-end gap-2 rounded-2xl border p-3 lg:grid-cols-[14rem_1fr_auto]">
      <EmpCell e={e} />
      <div className="grid gap-2 sm:grid-cols-4">
        <label className="space-y-1 text-xs text-muted-foreground">
          Add (৳)
          <input
            inputMode="numeric"
            value={add}
            disabled={locked}
            onChange={(x) => setAdd(x.target.value)}
            className={inputCls}
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Deduct (৳)
          <input
            inputMode="numeric"
            value={ded}
            disabled={locked}
            onChange={(x) => setDed(x.target.value)}
            className={inputCls}
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Festival bonus (৳)
          <input
            inputMode="numeric"
            value={fest}
            disabled={locked}
            onChange={(x) => setFest(x.target.value)}
            className={inputCls}
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Remarks
          <input
            value={note}
            disabled={locked}
            onChange={(x) => setNote(x.target.value)}
            className={inputCls}
          />
        </label>
      </div>
      <button type="button" disabled={locked} onClick={save} className={btn}>
        Save
      </button>
    </div>
  );
}
