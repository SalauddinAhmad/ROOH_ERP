import { SCHOOL, amountInWords, downloadPadPdf } from "@/lib/print-pad";
// Shared Fees blocks: page frame, money receipt, collection panel and fee-forward form.
import { Fragment, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "./ui";
import { ModulePage } from "./ModulePage";
import {
  ConfirmBox,
  DataTable,
  Field,
  FormGrid,
  GhostBtn,
  PrintBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  inputCls,
  parseForm,
  useCampusName,
  v,
} from "./forms";
import { useEmployeeCtx } from "./context";
import { CLASSES, fullName, useStudents, type StudentRec } from "@/lib/student-store";
import {
  PAY_MODES,
  balanceOf,
  fees,
  getFees,
  getFeeSync,
  monthLabel,
  refreshFees,
  studentDues,
  subscribeFeeSync,
  useFees,
  type InvoiceKind,
  type Payment,
} from "@/lib/fee-store";
import { closedDate } from "@/lib/finance-store";
import { fmtDate, taka } from "@/lib/portal-data";
import { thisMonth, today } from "@/lib/dates";

export function FeesPage(props: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return <ModulePage perm="module.fees" section="fees" sectionLabel="Fees" {...props} />;
}
export const approvalTone = (s: string) =>
  (s === "Approved" ? "success" : s === "Rejected" ? "danger" : "brand") as
    "success" | "danger" | "brand";

/** Month picker that submits "YYYY-MM". */
export function MonthField({
  label,
  name,
  defaultValue = thisMonth(),
  required,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-muted-foreground">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </span>
      <input
        type="month"
        name={name}
        defaultValue={defaultValue}
        data-label={label}
        className={inputCls}
      />
    </label>
  );
}

// ---------- Receipt ----------
export function Receipt({ p, onBack }: { p: Payment; onBack?: () => void }) {
  const stu = useStudents((s) => s.students.find((x) => x.id === p.studentId));
  const invoices = useFees((s) => s.invoices);
  const campus = useCampusName();
  const lines = p.lines.map((l) => {
    const inv = invoices.find((i) => i.id === l.invoiceId);
    return {
      id: l.invoiceId,
      fee: `${inv?.typeName ?? "Fee"}${inv && inv.kind !== "Regular" ? ` · ${inv.kind}` : ""}`,
      month: inv ? monthLabel(inv.month) : "—",
      amount: l.amount,
    };
  });
  const info: [string, string][] = [
    ["Student", stu ? `${fullName(stu)} (${p.studentId})` : p.studentId],
    ["Class", stu ? `${stu.className}-${stu.section}` : "—"],
    ["Campus", stu ? campus(stu.branchId, stu.buildingId) : "—"],
    ["Date", fmtDate(p.date)],
    ["Payment mode", p.reference ? `${p.mode} · ${p.reference}` : p.mode],
    ["Collected by", p.collectedBy],
    ["Status", p.status],
    ["Decided by", p.decidedBy ?? "—"],
  ];
  const pdf = () =>
    void downloadPadPdf(
      {
        title: `Money Receipt ${p.receiptNo}`,
        subtitle: info.map(([k, v]) => `${k}: ${v}`).join("  ·  "),
        signatures: ["Received by", "Accounts", "Guardian"],
        tables: [
          [
            ["Fee", "Month", "Amount (BDT)"],
            ...lines.map((l) => [l.fee, l.month, String(l.amount)]),
            [
              p.status === "Approved" ? "Approved payment" : "Collection amount",
              "",
              String(p.total),
            ],
            ["In words", amountInWords(p.total), ""],
          ],
        ],
      },
      `Money Receipt - ${p.studentId} - ${p.receiptNo}`,
    ).catch(() => toast.error("Could not create the PDF"));
  const copy = (label: string) => (
    <div
      key={label}
      className="print-card overflow-hidden rounded-2xl border bg-card shadow-soft print:rounded-none print:shadow-none"
    >
      <div className="flex items-center justify-between border-b-2 border-primary px-5 py-3">
        <div>
          <img src={SCHOOL.logo} alt={SCHOOL.name} className="h-9 w-auto object-contain" />
          <p className="mt-1 text-[10px] text-muted-foreground">
            {SCHOOL.address} · {SCHOOL.phone}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-semibold tracking-widest text-brand uppercase">{label}</p>
          <p className="font-bold text-primary">Money Receipt</p>
          <p className="font-mono text-xs">{p.receiptNo}</p>
        </div>
      </div>
      <div className="space-y-3 p-5">
        <dl className="grid grid-cols-3 gap-2 text-xs">
          {info.map(([k, val]) => (
            <div key={k}>
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-medium">{val}</dd>
            </div>
          ))}
        </dl>
        <table className="w-full border text-xs">
          <thead>
            <tr className="bg-muted text-left">
              <th className="border px-2 py-1">Fee</th>
              <th className="border px-2">Month</th>
              <th className="border px-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td className="border px-2 py-1">{l.fee}</td>
                <td className="border px-2">{l.month}</td>
                <td className="border px-2 text-right">{taka(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold text-primary">
              <td colSpan={2} className="border px-2 py-1">
                {p.status === "Approved" ? "Approved payment" : "Collection amount"}
              </td>
              <td className="border px-2 text-right">{taka(p.total)}</td>
            </tr>
          </tfoot>
        </table>
        <p className="text-xs">
          <span className="text-muted-foreground">In words:</span> <b>{amountInWords(p.total)}</b>
        </p>
        {p.note && <p className="text-xs text-muted-foreground">Note: {p.note}</p>}
        <div className="flex items-end justify-between gap-4 pt-6 text-[11px]">
          <Pill tone={approvalTone(p.status)}>
            {p.status === "Pending" ? "Awaiting approval" : p.status}
          </Pill>
          <div className="flex gap-6">
            {["Received by", "Accounts"].map((x) => (
              <span key={x} className="w-28 border-t border-foreground pt-1 text-center">
                {x}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2 print:hidden">
        {onBack && <GhostBtn onClick={onBack}>Back</GhostBtn>}
        <GhostBtn onClick={pdf}>Download PDF</GhostBtn>
        <PrintBtn label="Print Receipt" />
      </div>
      <div
        data-no-pad
        data-no-export
        className="mx-auto max-w-2xl space-y-4 print:max-w-none print:space-y-0"
      >
        {copy("Student Copy")}
        <div className="border-t border-dashed text-center text-[10px] text-muted-foreground print:my-3">
          ✂ cut here
        </div>
        {copy("Office Copy")}
      </div>
    </div>
  );
}

// ---------- Collection ----------
/** Shows a student's open fees, lets the cashier collect some or all of them, then shows the receipt. */
export function CollectPanel({ student, onDone }: { student: StudentRec; onDone?: () => void }) {
  const me = useEmployeeCtx();
  const state = useFees((s) => s);
  const d = studentDues(student.id, state);
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(d.open.map((r) => [r.inv.id, String(r.collectible)])),
  );
  const [done, setDone] = useState<Payment | null>(null);
  if (done)
    return (
      <Receipt
        p={done}
        onBack={() => {
          setDone(null);
          onDone?.();
        }}
      />
    );

  const total = d.open.reduce((a, r) => a + (Number(amounts[r.inv.id]) || 0), 0);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = parseForm(
      z.object({
        date: v.date(),
        mode: v.oneOf(PAY_MODES),
        reference: v.opt(40),
        note: v.opt(200),
        confirm: confirmSchema,
      }),
      e.currentTarget,
    );
    if (!f) return;
    const lines = d.open.map((r) => ({
      invoiceId: r.inv.id,
      amount: Math.round(Number(amounts[r.inv.id]) || 0),
    }));
    if (lines.some((l) => l.amount < 0)) return void toast.error("Amounts cannot be negative");
    const res = await fees.collect({
      studentId: student.id,
      date: f.date,
      mode: f.mode,
      reference: f.reference,
      note: f.note,
      lines,
      collectedBy: me?.name ?? "",
      collectedById: me?.id,
    });
    if (res.error) return void toast.error(res.error);
    if (!res.payment) return;
    toast.success(`Collected ${taka(res.payment.total)} — awaiting approval`);
    setDone(res.payment);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {[
          ["Total due", taka(d.due), "text-destructive"],
          ["Months due", String(d.months.length), "text-primary"],
          ["Last payment", d.lastPay ? fmtDate(d.lastPay.date) : "—", "text-primary"],
        ].map(([k, val, c]) => (
          <div key={k} className="rounded-2xl border bg-secondary/30 p-3">
            <p className="text-xs text-muted-foreground">{k}</p>
            <p className={`mt-1 text-lg font-bold ${c}`}>{val}</p>
          </div>
        ))}
      </div>
      {d.open.length === 0 ? (
        <p className="rounded-2xl border bg-success-soft p-4 text-center text-sm font-semibold text-success">
          No dues — everything is paid.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="overflow-hidden rounded-2xl border">
            {d.open.map((r) => (
              <div
                key={r.inv.id}
                className="flex flex-wrap items-center gap-3 border-b p-3 last:border-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-primary">
                    {r.inv.typeName}{" "}
                    <span className="font-normal text-muted-foreground">
                      · {monthLabel(r.inv.month)}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Fee {taka(r.inv.amount)}
                    {r.discount ? ` · discount ${taka(r.discount)}` : ""}
                    {r.paid ? ` · approved ${taka(r.paid)}` : ""}
                    {r.pending ? ` · awaiting approval ${taka(r.pending)}` : ""} · due{" "}
                    {fmtDate(r.inv.dueDate)}
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={r.collectible}
                  disabled={!r.collectible}
                  inputMode="numeric"
                  aria-label={`Amount for ${r.inv.typeName} ${r.inv.month}`}
                  value={amounts[r.inv.id] ?? ""}
                  onChange={(e) => setAmounts((a) => ({ ...a, [r.inv.id]: e.target.value }))}
                  className={`${inputCls} w-32 text-right`}
                />
              </div>
            ))}
            <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
              <span className="text-sm font-semibold">Collecting now</span>
              <span className="text-xl font-bold">{taka(total)}</span>
            </div>
          </div>
          <FormGrid>
            <Field label="Payment Date" name="date" type="date" required defaultValue={today()} />
            <SelectField
              label="Payment Mode"
              name="mode"
              required
              options={PAY_MODES}
              defaultValue="Cash"
            />
            <Field label="Reference / Txn ID" name="reference" />
          </FormGrid>
          <Field label="Note" name="note" />
          <ConfirmBox />
          <SubmitBtn>Collect {taka(total)}</SubmitBtn>
        </form>
      )}
    </div>
  );
}

/** Students table with a "Collect" action that opens the panel. */
export function StudentFeeRow({ s }: { s: StudentRec }) {
  const due = useFees((st) => studentDues(s.id, st).due);
  return (
    <span className={due ? "font-semibold text-destructive" : "text-success"}>
      {due ? taka(due) : "Paid"}
    </span>
  );
}

// ---------- Forward ----------
/** Creates monthly fees for every active student of the chosen class(es). */
export function ForwardForm({ kind }: { kind: InvoiceKind }) {
  const types = useFees((s) => s.feeTypes.filter((t) => t.approved));
  const infos = useFees((s) => s.feeInfos.filter((f) => f.active));
  const facilities = useFees((s) => s.facilities.filter((f) => f.active && f.approved));
  const members = useFees((s) => s.members);
  const studs = useStudents((s) => s.students.filter((x) => x.status === "Active"));
  const [cls, setCls] = useState(""),
    [type, setType] = useState(""),
    [infoId, setInfoId] = useState(""),
    [key, setKey] = useState(0),
    [skipped, setSkipped] = useState<string[]>([]);
  const info = infos.find((f) => f.id === infoId);
  const fac = facilities.find((f) => f.id === infoId);
  const infoOpts =
    kind === "Extra"
      ? facilities.map((f) => ({ value: f.id, label: `${f.name} · ${taka(f.amount)}` }))
      : infos
          .filter(
            (f) =>
              (!type || f.typeName === type) &&
              (f.scope === "Global" || !cls || f.className === cls),
          )
          .map((f) => ({
            value: f.id,
            label: `${f.typeName} · ${f.className || "All classes"} · ${taka(f.amount)}`,
          }));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(
      z.object({
        className: z.string().default(""),
        typeName: kind === "Extra" ? z.string().default("") : v.req(60),
        description: v.opt(120),
        amount: v.money(),
        month: z.string().regex(/^\d{4}-\d{2}$/, "must be selected"),
        dueDate: v.date(),
        confirm: confirmSchema,
      }),
      e.currentTarget,
    );
    if (!d) return;
    if (d.amount <= 0) return void toast.error("Amount must be more than 0");
    if (closedDate(`${d.month}-01`)) return void toast.error("This accounting period is closed");
    const targets =
      kind === "Extra"
        ? studs.filter(
            (s) =>
              fac &&
              members.some((m) => m.facilityId === fac.id && m.studentId === s.id) &&
              (!d.className || s.className === d.className),
          )
        : studs.filter((s) => !d.className || s.className === d.className);
    if (kind === "Extra" && !fac) return void toast.error("Select a facility");
    if (!targets.length)
      return void toast.error(
        kind === "Extra"
          ? "No students are enrolled in this facility"
          : "No active students in this class",
      );
    const result = await fees.forward(
      targets.map((s) => ({
        studentId: s.id,
        month: d.month,
        typeName: kind === "Extra" ? fac!.name : d.typeName,
        description: d.description || (kind === "Extra" ? fac!.name : d.typeName),
        amount: Math.round(d.amount),
        dueDate: d.dueDate,
        kind,
      })),
    );
    if (result.error) return void toast.error(result.error);
    setSkipped(result.skipped);
    toast[result.added ? "success" : "info"](
      result.added ? `Forwarded to ${result.added} students` : "Already forwarded for this month",
    );
    setKey((k) => k + 1);
    setInfoId("");
  };

  const auto = async () => {
    const m = thisMonth(),
      due = `${m}-10`;
    const list = studs.flatMap((s) =>
      infos
        .filter(
          (f) =>
            f.recurring &&
            (f.scope === "Global" || f.className === s.className) &&
            (!f.branchId || f.branchId === s.branchId),
        )
        .map((f) => ({
          studentId: s.id,
          month: m,
          typeName: f.typeName,
          description: f.description || f.typeName,
          amount: f.amount,
          dueDate: due,
          kind: "Regular" as const,
        })),
    );
    const result = await fees.forward(list);
    if (result.error) return void toast.error(result.error);
    setSkipped(result.skipped);
    toast[result.added ? "success" : "info"](
      result.added
        ? `${result.added} monthly fees forwarded for ${monthLabel(m)}`
        : `Monthly fees for ${monthLabel(m)} are already forwarded`,
    );
  };

  return (
    <Card
      title={
        kind === "Regular"
          ? "Forward fees to a class"
          : kind === "Dues"
            ? "Add previous dues"
            : "Forward extra facility fees"
      }
      action={
        kind === "Regular" ? (
          <button
            type="button"
            onClick={auto}
            className="h-10 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
          >
            Auto fees forward
          </button>
        ) : undefined
      }
    >
      <form key={`${key}-${infoId}`} onSubmit={submit} className="space-y-4" noValidate>
        <FormGrid>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">Class</span>
            <select
              name="className"
              value={cls}
              onChange={(e) => setCls(e.target.value)}
              className={inputCls}
            >
              <option value="">All classes</option>
              {CLASSES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {kind !== "Extra" &&
            (kind === "Dues" ? (
              <Field label="Fees Type" name="typeName" required defaultValue="Previous Dues" />
            ) : (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-muted-foreground">
                  Fees Type <span className="text-destructive">*</span>
                </span>
                <select
                  name="typeName"
                  data-label="Fees Type"
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setInfoId("");
                  }}
                  className={inputCls}
                >
                  <option value="">Select fees type</option>
                  {types.map((t) => (
                    <option key={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>
            ))}
          {kind !== "Dues" && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">
                {kind === "Extra" ? "Facility" : "Fees Info"}
              </span>
              <select
                value={infoId}
                onChange={(e) => setInfoId(e.target.value)}
                className={inputCls}
              >
                <option value="">
                  {kind === "Extra" ? "Select facility" : "Pick a saved amount (optional)"}
                </option>
                {infoOpts.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Field
            label="Description"
            name="description"
            defaultValue={info?.description ?? fac?.name}
          />
          <Field
            label="Amount (৳)"
            name="amount"
            type="number"
            required
            min={1}
            defaultValue={info?.amount ?? fac?.amount}
          />
          <MonthField label="Fee Month" name="month" required />
          <Field
            label="Due Date"
            name="dueDate"
            type="date"
            required
            defaultValue={`${thisMonth()}-10`}
          />
        </FormGrid>
        <p className="text-xs text-muted-foreground">
          {kind === "Extra"
            ? "Only students enrolled in the facility (Extra Fee List) get this fee."
            : "Every active student in the class gets this fee. A student who already has this fee type for the month is skipped and listed below."}
        </p>
        <ConfirmBox />
        <SubmitBtn>Add Fees</SubmitBtn>
      </form>
      {skipped.length > 0 && (
        <div className="mt-4 rounded-xl border border-brand/40 bg-brand/[0.06] p-3 text-sm">
          <p className="font-semibold">
            Not added, already billed for this fee and month ({skipped.length}):
          </p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            {skipped.map((id) => {
              const s = studs.find((x) => x.id === id);
              return <li key={id}>{s ? `${fullName(s)} (${id})` : id}</li>;
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function KV({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {items.map(([k, val]) => (
        <Fragment key={k}>
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="font-medium">{val}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
export { DataTable, balanceOf, getFees };

/**
 * Shown on fee screens when the last server refresh failed. The table under it must not be read as
 * current: the browser copy is not trusted until a refresh succeeds.
 */
export function FeeSyncNotice() {
  const sync = useSyncExternalStore(subscribeFeeSync, getFeeSync, getFeeSync);
  if (!sync.error) return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive print:hidden"
    >
      <span>{sync.error}</span>
      <button
        type="button"
        onClick={() => void refreshFees()}
        disabled={sync.loading}
        className="font-semibold underline disabled:opacity-50"
      >
        {sync.loading ? "Loading…" : "Try again"}
      </button>
    </div>
  );
}
