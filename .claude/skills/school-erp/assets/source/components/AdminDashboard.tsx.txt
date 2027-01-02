import { useState } from "react";
import { useBranches } from "@/lib/branches-client";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  CalendarOff,
  ClipboardCheck,
  Coins,
  GraduationCap,
  LayoutGrid,
  Megaphone,
  PhoneCall,
  Receipt,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { DateField } from "./DateField";
import { CURRENT_SESSION } from "@/lib/student-store";
import { Card, HeroCard, IconTile, Pill, StatCard } from "./ui";
import { useEmployeeCtx } from "./context";
import { attendanceLog, useEmployeeName } from "@/lib/hr-store";
import { dayOf } from "@/lib/academic-store";
import { useAttendanceDay } from "@/lib/academic-records-client";
import { useAcademics } from "@/lib/academic-setup-client";
import { SECTIONS, pageCount } from "@/lib/modules";
import { fmtDate } from "@/lib/portal-data";
import { useStudents } from "@/lib/student-store";
import { useFees, balanceOf, monthLabel } from "@/lib/fee-store";
import { useFinance } from "@/lib/finance-store";
import { useEntriesLoad } from "@/lib/finance-entries-client";
import { monthsWithSheet, usePayroll } from "@/lib/payroll-store";
import { useHrData } from "@/lib/hr-payroll-client";
import { leadStats, STAGES } from "@/lib/lead-rules";
import { refreshLeads, useLeadData } from "@/lib/lead-client";
import { ServerState } from "./settings-ui";
import { useCalendarItems } from "@/lib/calendar-client";
import { useFront } from "@/lib/front-client";
import { MiniCalendar } from "./calendar-ui";
import { ChairmanPanels } from "./workflow-overview-ui";
import { addMonths, dateOf, today } from "@/lib/dates";

const tk = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;

type Period = "today" | "month" | "session" | "custom";
const PERIODS: { id: Period; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "month", label: "This month" },
  { id: "session", label: "This session" },
  { id: "custom", label: "Custom" },
];
/** Session "2026-2027" runs with the calendar year of its first part (Jan–Dec 2026). */
function rangeOf(
  period: Period,
  from: string,
  to: string,
): { from: string; to: string; label: string } {
  const now = today();
  if (period === "today") return { from: now, to: now, label: "Today" };
  if (period === "month")
    return { from: now.slice(0, 7) + "-01", to: now, label: monthLabel(now.slice(0, 7)) };
  if (period === "session") {
    const y = CURRENT_SESSION.slice(0, 4);
    return { from: `${y}-01-01`, to: now, label: `Session ${CURRENT_SESSION}` };
  }
  const f = from && to && from > to ? to : from;
  const t = from && to && from > to ? from : to;
  return {
    from: f || now,
    to: t || now,
    label: f && t ? `${fmtDate(f)} – ${fmtDate(t)}` : "Custom range",
  };
}
const inRange = (date: string, from: string, to: string) => date >= from && date <= to;

/** Small percent ring used on the dashboard. */
function Ring({ pct, label, sub }: { pct: number; label: string; sub: string }) {
  const C = 2 * Math.PI * 34;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative size-24">
        <svg viewBox="0 0 80 80" className="size-24 -rotate-90">
          <circle cx="40" cy="40" r="34" className="stroke-muted" strokeWidth="8" fill="none" />
          <circle
            cx="40"
            cy="40"
            r="34"
            className="stroke-brand"
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${(pct / 100) * C} ${C}`}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center text-lg font-bold text-primary">
          {pct}%
        </span>
      </div>
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

/** Clean three-segment donut for the money split. */
function Donut({ segments }: { segments: { value: number; cls: string }[] }) {
  const total = Math.max(
    1,
    segments.reduce((a, s) => a + s.value, 0),
  );
  const C = 2 * Math.PI * 34;
  let done = 0;
  return (
    <svg viewBox="0 0 80 80" className="size-36 shrink-0 -rotate-90">
      <circle cx="40" cy="40" r="34" className="stroke-muted" strokeWidth="10" fill="none" />
      {segments.map((s, i) => {
        const frac = s.value / total;
        const offset = -done * C;
        done += frac;
        if (s.value <= 0) return null;
        return (
          <circle
            key={i}
            cx="40"
            cy="40"
            r="34"
            className={s.cls}
            strokeWidth="10"
            fill="none"
            strokeDasharray={`${Math.max(frac * C, 0.5)} ${C}`}
            strokeDashoffset={offset}
          />
        );
      })}
    </svg>
  );
}

/** Super Admin home: live whole-school overview, money, pipeline and every section. */
export function AdminDashboard() {
  const { items: calItems, loaded: calLoaded } = useCalendarItems();
  const e = useEmployeeCtx();
  // The staff list that check-ins are counted against is the server's, not this browser's.
  const employees = usePayroll((s) => s.people?.employees) ?? [];
  const nameOf = useEmployeeName();
  // Leave, check-ins and salary sheets are on the school server; until it answers they are unknown.
  const hrKnown = !!useHrData().data;
  const leaves = usePayroll((s) => s.people?.leaves) ?? [];
  const { branches, loaded: branchesLoaded } = useBranches();
  const students = useStudents((s) => s.students);
  const applicants = useStudents((s) => s.applicants);
  const feeState = useFees((s) => s);
  const finance = useFinance((s) => s);
  // Until the server has answered, vouchers and their approval count are unknown, not empty.
  const entries = useEntriesLoad();
  const entriesKnown = entries.state === "ready";
  const payrollState = usePayroll((s) => s);
  // Null until the server answers; the lead figures then say so instead of showing zero.
  const leadData = useLeadData();
  const leadList = leadData.data?.leads ?? [];
  const leadsKnown = !!leadData.data;
  const front = useFront((s) => s);

  const now = today();
  const [period, setPeriod] = useState<Period>("month");
  const [customFrom, setCustomFrom] = useState(now.slice(0, 7) + "-01");
  const [customTo, setCustomTo] = useState(now);
  const range = rangeOf(period, customFrom, customTo);
  const activeStudents = students.filter((s) => s.status === "Active");
  const pendingLeave = leaves.filter((l) => l.status === "Pending");

  // Today's attendance (students from Academics, staff from HR)
  const acad = useAcademics((s) => s);
  const checkins = usePayroll((s) => s.people?.checkins);
  const dow = dayOf(now);
  // Null until the server answers; then the card says so instead of showing zero as a fact.
  const attToday = useAttendanceDay(now);
  const marksToday = attToday?.total ?? 0;
  const presentToday = attToday?.present ?? 0;
  const studentPct = marksToday ? Math.round((presentToday / marksToday) * 100) : 0;
  const staffPresent = employees.filter((emp) => {
    const row = attendanceLog(emp, checkins?.[emp.id] ?? []).find((r) => r.date === now);
    return !!row && row.status !== "Absent" && row.status !== "Leave";
  }).length;
  const staffPct = employees.length ? Math.round((staffPresent / employees.length) * 100) : 0;

  // This month's money split for the donut
  const monthStart = now.slice(0, 7) + "-01";
  const paidThisMonth = feeState.payments
    .filter((p) => p.status === "Approved" && p.date >= monthStart && p.date <= now)
    .reduce((a, p) => a + p.total, 0);
  const pendingAmount = feeState.payments
    .filter((p) => p.status === "Pending" && p.date >= monthStart && p.date <= now)
    .reduce((a, p) => a + p.total, 0);

  // Today's schedule: how many class-sections sit in each period
  const nowTime = new Date().toTimeString().slice(0, 5);
  const classesToday = dow
    ? Object.values(acad.routine)
        .map((week) => week[dow] ?? [])
        .filter((slots) => slots.some((sl) => sl?.subject))
    : [];
  const periodCounts = acad.periods.map((p, pi) => ({
    ...p,
    count: classesToday.filter((slots) => slots[pi]?.subject).length,
  }));

  // Class enrollment
  const enrollment = [...new Set(activeStudents.map((s) => s.className))]
    .map((cls) => ({ cls, count: activeStudents.filter((s) => s.className === cls).length }))
    .sort((a, b) => b.count - a.count);
  const maxEnroll = Math.max(1, ...enrollment.map((x) => x.count));

  // Recent vouchers (income + expense, newest first)
  const vouchers = (
    entriesKnown
      ? [
          ...finance.incomes.map((i) => ({
            id: i.id,
            date: i.date,
            label: `${i.head}${i.studentId ? ` · ${i.studentId}` : ""}`,
            amount: i.amount,
            dir: "in" as const,
            status: i.status,
          })),
          ...finance.expenses.map((x) => ({
            id: x.id,
            date: x.date,
            label: `${x.subHead || x.head} · ${x.to}`,
            amount: x.amount,
            dir: "out" as const,
            status: x.status,
          })),
        ]
      : []
  )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  // Money (filtered by the chosen range)
  const collectedToday = feeState.payments
    .filter((p) => p.status === "Approved" && p.date === now)
    .reduce((a, p) => a + p.total, 0);
  const collected = feeState.payments
    .filter((p) => p.status === "Approved" && inRange(p.date, range.from, range.to))
    .reduce((a, p) => a + p.total, 0);
  const dues = feeState.invoices.reduce(
    (a, inv) => a + Math.max(0, balanceOf(inv, feeState).due),
    0,
  );
  const pendingFeePayments = feeState.payments.filter((p) => p.status === "Pending").length;
  const pendingFinance = entriesKnown
    ? finance.incomes.filter((i) => i.status === "Pending").length +
      finance.expenses.filter((x) => x.status === "Pending").length
    : 0;

  const waitingSheets = monthsWithSheet("Waiting for approval", payrollState).length;

  // Collection trend: one bar per month inside the chosen range
  const months: { key: string; label: string; total: number }[] = [];
  {
    const end = range.to.slice(0, 7);
    for (
      let key = range.from.slice(0, 7);
      key <= end && months.length < 24;
      key = addMonths(key, 1)
    ) {
      months.push({
        key,
        label: monthLabel(key),
        total: feeState.payments
          .filter(
            (p) =>
              p.status === "Approved" &&
              p.date.startsWith(key) &&
              inRange(p.date, range.from, range.to),
          )
          .reduce((a, p) => a + p.total, 0),
      });
    }
  }
  const maxMonth = Math.max(1, ...months.map((m) => m.total));

  // Leads & admissions (new leads counted inside the range)
  const ls = leadStats(leadList, now);
  const newLeads = leadList.filter((l) =>
    inRange(dateOf(l.createdAt), range.from, range.to),
  ).length;
  const pipeline = STAGES.filter((s) => s !== "Lost").map((s) => ({
    stage: s,
    count: leadList.filter((l) => l.stage === s).length,
  }));
  const maxPipe = Math.max(1, ...pipeline.map((p) => p.count));
  const pendingApplicants = applicants.filter((a) => a.status === "Pending").length;

  // Front office
  // Null until the server answers; the events card then says so instead of "none".
  const openComplaints = front?.complaints.filter((c) => c.status === "Open").length ?? 0;
  const upcoming = (front?.events ?? [])
    .filter((ev) => ev.date >= now)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);

  const attention: { label: string; count: number; to: string }[] = [
    {
      label: "Fee payments awaiting approval",
      count: pendingFeePayments,
      to: "/staff/fees/approval",
    },
    {
      label: "Income / expense awaiting approval",
      count: pendingFinance,
      to: "/staff/finance/approve-income",
    },
    {
      label: "Salary sheets awaiting your approval",
      count: waitingSheets,
      to: "/staff/hr/salary-generate",
    },
    { label: "Leave requests to decide", count: pendingLeave.length, to: "/staff/leave-requests" },
    { label: "Lead follow-ups due today or earlier", count: ls.due, to: "/staff/front/leads" },
    { label: "Open complaints", count: openComplaints, to: "/staff/front/complaints" },
    {
      label: "Admission applications pending",
      count: pendingApplicants,
      to: "/staff/students/applicants",
    },
  ].filter((a) => a.count > 0);

  const quick = [
    { label: "Collect fee", to: "/staff/fees/collect", icon: Receipt },
    { label: "New student", to: "/staff/students/admit", icon: UserPlus },
    { label: "Add lead", to: "/staff/front/leads", icon: PhoneCall },
    { label: "Add expense", to: "/staff/finance/add-expense", icon: Wallet },
  ];

  return (
    <div className="space-y-5">
      <HeroCard>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-primary-foreground/70">Today, {fmtDate(today())}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Welcome, {e.name.split(" ")[0]}</h1>
            <p className="mt-1 text-sm text-primary-foreground/70">
              {e.designation} · Full access to every branch and section
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-right sm:flex sm:gap-6">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-primary-foreground/60">
                Collected today
              </p>
              <p className="text-lg font-bold">{tk(collectedToday)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-primary-foreground/60">
                {range.label}
              </p>
              <p className="text-lg font-bold">{tk(collected)}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-primary-foreground/60">
                Total dues
              </p>
              <p className="text-lg font-bold">{tk(dues)}</p>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {branches.map((b) => (
            <span
              key={b.id}
              className="rounded-full bg-primary-foreground/10 px-3 py-1 text-xs font-semibold"
            >
              {b.name} · {b.buildings.length} building
            </span>
          ))}
          <span className="mx-1 hidden h-4 w-px bg-primary-foreground/20 sm:block" />
          {quick.map((q) => (
            <Link
              key={q.label}
              to={q.to}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-1.5 text-xs font-semibold transition hover:bg-primary-foreground/25"
            >
              <q.icon className="size-3.5" /> {q.label}
            </Link>
          ))}
        </div>
      </HeroCard>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-full border bg-card p-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${period === p.id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-primary"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {period === "custom" && (
          <div className="flex flex-wrap items-end gap-2">
            <DateField label="From" value={customFrom} onChange={setCustomFrom} className="w-40" />
            <DateField label="To" value={customTo} onChange={setCustomTo} className="w-40" />
          </div>
        )}
        <p className="text-xs font-medium text-muted-foreground">
          Showing: <span className="font-semibold text-primary">{range.label}</span>
        </p>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          icon={GraduationCap}
          label="Students"
          value={String(activeStudents.length)}
          sub={`${applicants.length} applicants`}
        />
        <StatCard
          icon={Users}
          label="Staff"
          value={hrKnown ? String(employees.length) : "—"}
          sub="Active employees"
        />
        <StatCard
          icon={Coins}
          label="Collected"
          value={tk(collected)}
          sub={range.label}
          tone="success"
        />
        <StatCard
          icon={Wallet}
          label="Fees due"
          value={tk(dues)}
          sub="All students"
          tone={dues > 0 ? "brand" : "default"}
        />
        <StatCard
          icon={Megaphone}
          label="Leads"
          value={leadsKnown ? String(ls.total) : "—"}
          sub={
            leadsKnown
              ? `${newLeads} new in range · ${ls.conversion}% admitted`
              : leadData.failed
                ? "Could not load"
                : "Loading…"
          }
        />
        <StatCard
          icon={CalendarOff}
          label="Pending leave"
          value={hrKnown ? String(pendingLeave.length) : "—"}
          sub="Waiting for decision"
          tone={pendingLeave.length ? "brand" : "success"}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          <Card title="Today's attendance" link="/staff/academics/attendance">
            {dow ? (
              <>
                <div className="flex items-center justify-around gap-2 py-3">
                  <Ring
                    pct={studentPct}
                    label="Students"
                    sub={attToday ? `${presentToday}/${marksToday} present` : "—"}
                  />
                  <Ring
                    pct={staffPct}
                    label="Staff"
                    sub={hrKnown ? `${staffPresent}/${employees.length} present` : "—"}
                  />
                </div>
                <p className="border-t pt-2.5 text-xs text-muted-foreground">
                  Recorded for {attToday?.classes ?? "—"} of {acad.sections.length} classes
                </p>
              </>
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Weekend — no classes today
              </p>
            )}
          </Card>
          <Card title="This month's fees" link="/staff/fees/collected">
            <div className="flex items-center gap-5 py-2">
              <Donut
                segments={[
                  { value: paidThisMonth, cls: "stroke-success" },
                  { value: pendingAmount, cls: "stroke-brand" },
                  { value: dues, cls: "stroke-muted-foreground/30" },
                ]}
              />
              <ul className="min-w-0 flex-1 space-y-2.5 text-sm">
                <li className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full bg-success" />
                  <span className="min-w-0 flex-1 truncate">Collected</span>
                  <span className="font-semibold">{tk(paidThisMonth)}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full bg-brand" />
                  <span className="min-w-0 flex-1 truncate">Awaiting approval</span>
                  <span className="font-semibold">{tk(pendingAmount)}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full bg-muted-foreground/40" />
                  <span className="min-w-0 flex-1 truncate">Outstanding dues</span>
                  <span className="font-semibold">{tk(dues)}</span>
                </li>
              </ul>
            </div>
          </Card>
          <Card title="Today's schedule" link="/staff/academics/class-routine">
            {dow ? (
              <ul className="space-y-1 pt-1">
                {periodCounts.map((p) => {
                  const current = nowTime >= p.start && nowTime < p.end;
                  return (
                    <li
                      key={p.no}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${current ? "bg-brand/10 font-semibold" : ""}`}
                    >
                      <span className="w-12 shrink-0 text-xs text-muted-foreground">{p.start}</span>
                      <span className="min-w-0 flex-1 truncate">
                        Period {p.no}
                        {current ? " · now" : ""}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {p.count} class{p.count === 1 ? "" : "es"}
                      </span>
                    </li>
                  );
                })}
                {periodCounts.every((p) => p.count === 0) && (
                  <li className="py-4 text-center text-sm text-muted-foreground">
                    No classes scheduled today
                  </li>
                )}
              </ul>
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Weekend — no classes today
              </p>
            )}
          </Card>
          <Card title="Class enrollment" link="/staff/students/admit">
            <ul className="space-y-2.5 pt-1">
              {enrollment.slice(0, 8).map((x) => (
                <li key={x.cls}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium">{x.cls}</span>
                    <span className="font-semibold text-primary">{x.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted/60">
                    <div
                      className="h-2 rounded-full bg-primary"
                      style={{ width: `${(x.count / maxEnroll) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
              {enrollment.length === 0 && (
                <li className="py-4 text-center text-sm text-muted-foreground">
                  No active students yet
                </li>
              )}
            </ul>
          </Card>
        </div>

        <MiniCalendar items={calItems} loaded={calLoaded} />
      </div>

      <ChairmanPanels />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Needs your attention" className="lg:col-span-2">
          {attention.length === 0 && (!front || !leadsKnown || !entriesKnown) ? (
            <p className="py-6 text-sm text-muted-foreground">
              {leadData.failed || entries.state === "failed"
                ? "Could not load everything from the school server."
                : "Loading…"}
            </p>
          ) : attention.length === 0 ? (
            <div className="flex items-center gap-3 py-6 text-sm text-muted-foreground">
              <ClipboardCheck className="size-5 text-success" /> Everything is up to date — nothing
              waiting on you.
            </div>
          ) : (
            <ul className="divide-y">
              {attention.map((a) => (
                <li key={a.label}>
                  <Link
                    to={a.to}
                    className="flex items-center gap-3 py-3 text-sm transition hover:text-primary"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-sm font-bold text-brand">
                      {a.count}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{a.label}</span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Admission pipeline" link="/staff/front/leads">
          {!leadsKnown && (
            <ServerState failed={leadData.failed} onRetry={() => void refreshLeads()} />
          )}
          <ul className="space-y-2.5 pt-1">
            {pipeline.map((p) => (
              <li key={p.stage}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium">{p.stage}</span>
                  <span className="font-semibold text-primary">{leadsKnown ? p.count : "—"}</span>
                </div>
                <div className="h-2 rounded-full bg-muted/60">
                  <div
                    className={`h-2 rounded-full ${p.stage === "Admitted" ? "bg-success" : "bg-brand"}`}
                    style={{ width: `${(p.count / maxPipe) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
            {leadsKnown
              ? `${ls.due} follow-up${ls.due === 1 ? "" : "s"} due · ${ls.conversion}% conversion`
              : "—"}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Recent vouchers" link="/staff/finance/transactions" className="lg:col-span-3">
          {!entriesKnown && (
            <ServerState failed={entries.state === "failed"} onRetry={() => void entries.load()} />
          )}
          <ul className="divide-y">
            {vouchers.map((v) => (
              <li key={v.id} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{v.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(v.date)}</span>
                <Pill tone={v.status === "Approved" ? "success" : "brand"}>{v.status}</Pill>
                <span
                  className={`w-24 shrink-0 text-right font-semibold ${v.dir === "in" ? "text-success" : "text-destructive"}`}
                >
                  {v.dir === "in" ? "+" : "−"}
                  {tk(v.amount)}
                </span>
              </li>
            ))}
            {entriesKnown && vouchers.length === 0 && (
              <li className="py-4 text-center text-sm text-muted-foreground">
                No transactions yet
              </li>
            )}
          </ul>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Upcoming events" link="/staff/front/events" className="lg:col-span-3">
          {upcoming.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              {front ? "No event scheduled" : "Loading…"}
            </p>
          ) : (
            <ul className="divide-y">
              {upcoming.map((ev) => (
                <li key={ev.id} className="flex items-center gap-3 py-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <CalendarDays className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{ev.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {fmtDate(ev.date)} · {ev.venue}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card title="Pending leave" link="/staff/leave-requests">
          {pendingLeave.length === 0 ? (
            <p className="py-3 text-center text-sm text-muted-foreground">
              {hrKnown ? "Nothing waiting" : "Not loaded from the school server"}
            </p>
          ) : (
            <ul className="divide-y">
              {pendingLeave.slice(0, 4).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0 truncate">
                    {nameOf(l.empId)} · {l.type}, {l.days}d
                  </span>
                  <Pill tone="brand">Pending</Pill>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Branches" link="/staff/branches">
          {!branchesLoaded && (
            <p className="py-2.5 text-sm text-muted-foreground">
              Not loaded from the school server
            </p>
          )}
          <ul className="divide-y">
            {branches.map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-2.5 text-sm">
                <Building2 className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                <span className="text-xs text-muted-foreground">{b.buildings.length} building</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Coverage">
          <div className="flex items-center gap-3 py-2">
            <IconTile icon={LayoutGrid} tone="brand" />
            <div>
              <p className="text-lg font-bold text-primary">
                {SECTIONS.length} sections · {SECTIONS.reduce((a, s) => a + pageCount(s), 0)} pages
              </p>
              <p className="text-xs text-muted-foreground">
                Rebuilt from the old ERP, keyed by Student ID
              </p>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
            <AlertTriangle className="size-4 shrink-0 text-brand" />
            Demo data lives in this browser only until the school server is connected.
          </div>
        </Card>
      </div>

      <div className="grid gap-4">
        <Card title={`Fee collection — ${range.label}`} link="/staff/fees/collected">
          <div className="flex h-44 items-end gap-3 pt-2">
            {months.map((m) => (
              <div key={m.key} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <p className="text-[11px] font-semibold text-primary">
                  {m.total ? tk(m.total) : "—"}
                </p>
                <div className="flex h-28 w-full items-end rounded-lg bg-muted/60">
                  <div
                    className="w-full rounded-lg bg-gradient-to-t from-primary to-brand transition-all"
                    style={{ height: `${Math.max(m.total ? 6 : 2, (m.total / maxMonth) * 100)}%` }}
                  />
                </div>
                <p className="truncate text-[11px] text-muted-foreground">{m.label}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
