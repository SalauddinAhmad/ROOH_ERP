// Shared building blocks for HR & Payroll pages (same pattern as other sections).
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { ModulePage } from "./ModulePage";
import { Brand } from "./Brand";
import { Card, Pill } from "./ui";
import { DataTable, FilterSelect, GhostBtn, PrintBtn, inputCls } from "./forms";
import { HrData } from "./HrData";
import { payrollServer } from "@/lib/hr-payroll-client";
import type { Employee } from "@/lib/staff-data";
import { monthLabel } from "@/lib/fee-store";
import { fmtDate, taka } from "@/lib/portal-data";
import {
  EMP_TYPES,
  payslipLines,
  peopleOf,
  usePayroll,
  type PayRow,
  type SheetStatus,
} from "@/lib/payroll-store";
import { addMonths, thisMonth } from "@/lib/dates";

export function HRPage(props: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { children, ...page } = props;
  return (
    <ModulePage perm="module.hr" section="hr" sectionLabel="HR & Payroll" {...page}>
      <HrData>{children}</HrData>
    </ModulePage>
  );
}

/** The staff list as the school server holds it. Empty until it has loaded. */
export const useStaff = () => usePayroll((s) => peopleOf(s).employees);
/** Employee ID → name; an ID that is not in the staff list is shown as it is. */
export function useStaffName(): (id: string) => string {
  const staff = useStaff();
  return (id) => staff.find((e) => e.id === id)?.name ?? id;
}

/** All staff, plus a type/department/search filter bar. */
export function useStaffFilter() {
  const emps = useStaff();
  const depts = usePayroll((s) => s.departments).map((d) => d.name);
  const [type, setType] = useState(""),
    [dept, setDept] = useState(""),
    [q, setQ] = useState("");
  const list = useMemo(
    () =>
      emps
        .filter(
          (e) =>
            (!type || e.employeeType === type) &&
            (!dept || e.department === dept) &&
            `${e.id} ${e.name} ${e.designation}`.toLowerCase().includes(q.trim().toLowerCase()),
        )
        .sort((a, b) => a.id.localeCompare(b.id)),
    [emps, type, dept, q],
  );
  const ui = (
    <div className="grid gap-2 sm:grid-cols-3">
      <FilterSelect
        value={type}
        onChange={setType}
        options={EMP_TYPES}
        placeholder="All employee types"
      />
      <FilterSelect
        value={dept}
        onChange={setDept}
        options={[...new Set([...depts, ...emps.map((e) => e.department)])]}
        placeholder="All departments"
      />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value.slice(0, 60))}
        placeholder="Search employee ID / name…"
        aria-label="Search employee"
        className={inputCls}
      />
    </div>
  );
  return { list, ui, all: emps };
}

export const empOptions = (emps: Employee[]) =>
  emps.map((e) => ({ value: e.id, label: `${e.name} (${e.id})` }));

/** Last 12 months + next month, as a controlled select. */
export function MonthSelect({
  value,
  onChange,
  label = "Month",
}: {
  value: string;
  onChange: (m: string) => void;
  label?: string;
}) {
  // Next month first, then this month and the twelve before it.
  const opts = Array.from({ length: 14 }, (_, i) => addMonths(thisMonth(), 1 - i));
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className={`${inputCls} sm:w-44`}
    >
      {opts.map((m) => (
        <option key={m} value={m}>
          {monthLabel(m)}
        </option>
      ))}
    </select>
  );
}
export const useMonth = () => useState(thisMonth());

export function EmpCell({ e }: { e: { id: string; name: string } }) {
  return (
    <span>
      <b className="text-primary">{e.name}</b>
      <span className="block font-mono text-xs text-muted-foreground">{e.id}</span>
    </span>
  );
}

/** Title / Designation simple list editor. */
export function ListEditor({ kind, label }: { kind: "titles" | "designations"; label: string }) {
  const items = usePayroll((s) => s[kind]);
  const [v, setV] = useState("");
  const add = async () => {
    const x = v.replace(/\s+/g, " ").trim();
    if (!x) return void toast.error(`${label} is required`);
    const err = await payrollServer.addListItem(kind, x.slice(0, 60));
    if (err) toast.error(err);
    else {
      toast.success("Added");
      setV("");
    }
  };
  return (
    <Card>
      <div className="mb-4 flex gap-2">
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder={label}
          aria-label={label}
          maxLength={60}
          className={inputCls}
        />
        <button
          type="button"
          onClick={add}
          className="h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
        >
          Add
        </button>
      </div>
      <DataTable
        rowKey={(x) => x}
        rows={items.map((x) => x)}
        cols={[
          { label: "SL.", cell: (x) => items.indexOf(x) + 1 },
          { label, cell: (x) => x, primary: true },
          {
            label: "Action",
            cell: (x) => (
              <GhostBtn
                tone="danger"
                onClick={async () => {
                  const err = await payrollServer.removeListItem(kind, x);
                  if (err) toast.error(err);
                }}
              >
                <Trash2 className="inline size-4" />
              </GhostBtn>
            ),
          },
        ]}
      />
    </Card>
  );
}

/** Printable payslip for one employee and month. */
export function Payslip({ r, month, status }: { r: PayRow; month: string; status: SheetStatus }) {
  const { earnings, deductions } = payslipLines(r);
  return (
    <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border bg-card shadow-soft break-inside-avoid print:shadow-none print:break-after-page">
      <div className="flex items-center justify-between bg-primary px-6 py-4">
        <Brand light className="h-9" />
        <div className="text-right text-primary-foreground">
          <p className="text-[10px] font-semibold tracking-widest uppercase opacity-70">Payslip</p>
          <p className="font-bold">{monthLabel(month)}</p>
        </div>
      </div>
      <div className="space-y-5 p-6">
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          {[
            ["Employee", `${r.name} (${r.empId})`],
            ["Designation", r.designation],
            ["Department", r.department],
            ["Joined", fmtDate(r.joined)],
            ["Payable days", `${r.payableDays} / ${r.workingDays}`],
            ["Paid by", r.payType],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["Earnings", earnings, r.totalEarning],
              ["Deductions", deductions, r.totalDeduction],
            ] as const
          ).map(([t, lines, total]) => (
            <div key={t} className="rounded-2xl border p-4">
              <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {t}
              </p>
              <ul className="space-y-1 text-sm">
                {lines.map((line) => (
                  <li key={line.label} className="flex justify-between gap-3">
                    <span>{line.label}</span>
                    <span>{taka(line.amount)}</span>
                  </li>
                ))}
                {!lines.length && <li className="text-muted-foreground">None</li>}
              </ul>
              <p className="mt-2 flex justify-between border-t pt-2 text-sm font-bold text-primary">
                <span>Total</span>
                <span>{taka(total)}</span>
              </p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Attendance: {r.absent} absent ({r.unauthorised} unauthorised) · {r.late} late ·{" "}
          {r.specialLeave} special leave · {r.shortLeave} short/early leave
          {r.remarks ? ` · ${r.remarks}` : ""}
        </p>
        <div className="flex items-center justify-between rounded-2xl bg-brand/10 px-5 py-4">
          <span className="text-sm font-semibold text-primary">Net payable</span>
          <span className="text-2xl font-bold text-brand">{taka(r.net)}</span>
        </div>
        <div className="flex items-end justify-between pt-6 text-xs">
          <Pill tone={status === "Approved" ? "success" : "neutral"}>
            {status === "Approved" ? "Salary approved" : status}
          </Pill>
          <span className="border-t px-6 pt-1 text-muted-foreground">HR & Accounts</span>
        </div>
      </div>
    </div>
  );
}

/** Branded printable letter (NOC, experience, appointment…). */
export function LetterDoc({
  title,
  date,
  to,
  body,
}: {
  title: string;
  date: string;
  to: string;
  body: string;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex justify-end print:hidden">
        <PrintBtn label="Print letter" />
      </div>
      <div className="overflow-hidden rounded-2xl border bg-card shadow-soft print:border-0 print:shadow-none">
        <div className="flex items-center justify-between border-b-4 border-brand bg-primary px-8 py-5">
          <Brand light className="h-10" />
          <p className="text-right text-xs text-primary-foreground opacity-80">
            ROOH International School
            <br />
            House 35, Road 05, Sector 13, Uttara, Dhaka
          </p>
        </div>
        <div className="space-y-5 px-8 py-8 text-sm leading-relaxed">
          <p className="text-right text-muted-foreground">Date: {fmtDate(date)}</p>
          <p className="font-semibold">{to}</p>
          <h2 className="text-center text-lg font-bold tracking-wide text-primary uppercase">
            {title}
          </h2>
          {body
            .split("\n")
            .filter(Boolean)
            .map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          <div className="flex justify-between pt-16 text-xs">
            <span className="border-t px-6 pt-1">Head of HR</span>
            <span className="border-t px-6 pt-1">Principal</span>
          </div>
        </div>
      </div>
    </div>
  );
}
