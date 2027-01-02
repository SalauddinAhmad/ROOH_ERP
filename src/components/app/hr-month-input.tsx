// Per-month inputs for each employee: overtime hours, or adjustments + festival bonus.
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "./ui";
import { EmpCell, HRPage, MonthSelect, useMonth, useStaffFilter } from "./hr-ui";
import { inputCls } from "./forms";
import type { Employee } from "@/lib/staff-data";
import { amountOf, cleanAmount } from "@/lib/amount";
import { pKey, salarySheet, sheetStatus, usePayroll } from "@/lib/payroll-store";
import { payrollServer } from "@/lib/hr-payroll-client";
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
  const ps = usePayroll((s) => s);
  const status = sheetStatus(month, ps);
  const locked = status === "Approved" || status === "Waiting for approval";
  const onSheet = new Set(salarySheet(month, ps).map((r) => r.empId));
  const staff = f.list.filter((e) => onSheet.has(e.id));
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
          {status === "Approved"
            ? "The salary of this month is already approved, so changes are locked."
            : "The salary of this month is waiting for the Managing Director, so changes are locked."}
        </p>
      )}
      <Card>
        <div className="space-y-2">
          {!staff.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nobody here is on the salary sheet of this month
            </p>
          )}
          {staff.map((e) =>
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

const btn =
  "h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground disabled:opacity-40";

function OtRow({ e, month, locked }: { e: Employee; month: string; locked: boolean }) {
  const s = usePayroll((x) => x);
  const [h, setH] = useState(String(s.overtime[pKey(e.id, month)] ?? 0));
  const save = async () => {
    const n = amountOf(h);
    if (n > 120) return void toast.error("Overtime cannot be more than 120 hours a month");
    const err = await payrollServer.setMonthInputs({
      employeeId: e.id,
      month,
      overtimeHours: n,
    });
    if (err) toast.error(err);
    else toast.success(`${e.name}: ${n} h saved`);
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
          onChange={(x) => setH(cleanAmount(x.target.value).slice(0, 6))}
          className={inputCls}
        />
      </label>
      <p className="pb-3 text-sm font-semibold text-primary">
        {taka(Math.round(amountOf(h) * s.otRate))}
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
  const save = async () => {
    const adjustment = { add: amountOf(add), deduct: amountOf(ded), note: note.slice(0, 120) };
    const err = await payrollServer.setMonthInputs({
      employeeId: e.id,
      month,
      adjustment,
      festival: amountOf(fest),
    });
    if (err) toast.error(err);
    else toast.success(`${e.name} saved`);
  };
  return (
    <div className="grid items-end gap-2 rounded-2xl border p-3 lg:grid-cols-[14rem_1fr_auto]">
      <EmpCell e={e} />
      <div className="grid gap-2 sm:grid-cols-4">
        <label className="space-y-1 text-xs text-muted-foreground">
          Add (৳)
          <input
            inputMode="decimal"
            value={add}
            disabled={locked}
            onChange={(x) => setAdd(cleanAmount(x.target.value))}
            className={inputCls}
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Deduct (৳)
          <input
            inputMode="decimal"
            value={ded}
            disabled={locked}
            onChange={(x) => setDed(cleanAmount(x.target.value))}
            className={inputCls}
          />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Festival bonus (৳)
          <input
            inputMode="decimal"
            value={fest}
            disabled={locked}
            onChange={(x) => setFest(cleanAmount(x.target.value))}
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
