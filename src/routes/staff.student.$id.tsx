import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { BookOpen, CalendarCheck, ChevronLeft, Library, Printer, ShieldAlert, Sparkles, Wallet } from "lucide-react";
import { Card, Pill, StatCard } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { ProfileView } from "@/components/app/AdmissionExtras";
import { DataTable } from "@/components/app/forms";
import { fullName, useStudents } from "@/lib/student-store";
import { monthLabel, studentDues, useFees } from "@/lib/fee-store";
import { useAcademics } from "@/lib/academic-store";
import { useSpr } from "@/lib/spr-store";
import { fmtDate, taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/student/$id")({
  head: ({ params }) => ({ meta: [{ title: `${params.id} — Student Record — ROOH ERP` }, { name: "robots", content: "noindex" }] }),
  component: StudentRecordPage,
});

const TABS = ["Overview", "Fees", "Attendance", "Academics", "Hifz & Arabic", "Clubs & Library", "Records"] as const;
type Tab = (typeof TABS)[number];

function StudentRecordPage() {
  const { id } = Route.useParams();
  const sst = useStudents((s) => s);
  const fst = useFees((s) => s);
  const ast = useAcademics((s) => s);
  const pst = useSpr((s) => s);
  const [tab, setTab] = useState<Tab>("Overview");
  const s = sst.students.find((x) => x.id === id);

  if (!s) return (
    <RequirePerm perm="module.students">
      <Card><p className="py-10 text-center text-sm text-muted-foreground">No student found with ID <b className="text-primary">{id}</b>.</p></Card>
    </RequirePerm>
  );

  // Everything below is looked up by the one Student ID.
  const dues = studentDues(id, fst);
  const pays = fst.payments.filter((p) => p.studentId === id).sort((a, b) => b.date.localeCompare(a.date));
  const discounts = fst.discounts.filter((d) => d.studentId === id);
  const att = Object.entries(ast.attendance).filter(([k, m]) => k.startsWith(`${s.className}|`) && m[id]).map(([k, m]) => ({ date: k.split("|")[2]!, mark: m[id]! })).sort((a, b) => b.date.localeCompare(a.date));
  const present = att.filter((a) => a.mark !== "A").length;
  const marks = ast.tasks.filter((t) => t.marks[id] !== undefined).map((t) => ({ t, got: t.marks[id]! })).sort((a, b) => b.t.date.localeCompare(a.t.date));
  const diary = ast.diary.filter((d) => d.className === s.className && d.section === s.section && (!d.studentId || d.studentId === id));
  const halaqas = pst.halaqas.filter((h) => h.students.includes(id));
  const daily = pst.daily.filter((d) => d.rows[id]).sort((a, b) => b.date.localeCompare(a.date));
  const clubs = pst.members.filter((m) => m.studentId === id).map((m) => ({ ...m, name: pst.clubs.find((c) => c.id === m.clubId)?.name ?? "—" }));
  const loans = pst.issues.filter((i) => i.kind === "Student" && i.personId === id);
  const buys = pst.sales.filter((x) => x.buyerId === id);
  const incidents = sst.incidents.filter((x) => x.studentId === id);
  const exits = sst.exits.filter((x) => x.studentId === id), tcs = sst.tcRequests.filter((x) => x.studentId === id);
  const siblings = sst.students.filter((x) => x.id !== id && (x.fatherPhone === s.fatherPhone || x.motherPhone === s.motherPhone));
  const item = (iid: string) => pst.items.find((i) => i.id === iid)?.title ?? iid;

  return (
    <RequirePerm perm="module.students">
      <div className="space-y-5">
        <Link to="/staff/students/list" className="inline-flex items-center gap-1 text-xs font-semibold text-brand print:hidden"><ChevronLeft className="size-4" /> Student Details</Link>

        <section className="relative overflow-hidden rounded-3xl bg-primary p-6 text-primary-foreground shadow-soft sm:p-8">
          <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-brand/30 blur-2xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="grid size-20 shrink-0 place-items-center rounded-3xl bg-brand text-2xl font-bold text-brand-foreground">{s.firstName[0]}{s.lastName[0]}</div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase opacity-70">Student ID</p>
              <p className="font-mono text-3xl font-bold tracking-wider sm:text-4xl">{s.id}</p>
              <p className="mt-1 text-lg font-semibold">{fullName(s)}</p>
              <p className="text-sm opacity-75">{s.className} · Section {s.section} · {s.session} · House {s.house || "—"}</p>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${s.status === "Active" ? "bg-success text-background" : "bg-background/20"}`}>{s.status}</span>
              <button type="button" onClick={() => window.print()} className="flex h-9 items-center gap-2 rounded-full bg-background/15 px-4 text-xs font-semibold hover:bg-background/25"><Printer className="size-4" /> Print record</button>
            </div>
          </div>
        </section>

        <div className="grid gap-3 sm:grid-cols-4">
          <StatCard icon={Wallet} label="Fees due" value={taka(dues.due)} sub={dues.months.length ? dues.months.map(monthLabel).join(", ") : "All clear"} tone={dues.due ? "danger" : "success"} />
          <StatCard icon={CalendarCheck} label="Attendance" value={att.length ? `${Math.round((present / att.length) * 100)}%` : "—"} sub={`${att.length} days recorded`} tone="brand" />
          <StatCard icon={BookOpen} label="Marks recorded" value={String(marks.length)} sub="HW · CW · CT · Projects" />
          <StatCard icon={Sparkles} label="Halaqa & clubs" value={String(halaqas.length + clubs.length)} />
        </div>

        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 print:hidden" role="tablist">
          {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition ${tab === t ? "bg-primary text-primary-foreground" : "border bg-card text-muted-foreground hover:text-primary"}`}>{t}</button>)}
        </div>

        {tab === "Overview" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Student & guardians"><KV rows={[["Date of birth", fmtDate(s.dob)], ["Gender", s.gender], ["Religion", s.religion], ["Nationality", s.nationality], ["Birth certificate", s.birthCert || "—"], ["Father", `${s.fatherName} · ${s.fatherPhone}`], ["Mother", `${s.motherName} · ${s.motherPhone}`], ["Address", s.address], ["Admitted on", fmtDate(s.admittedOn)], ["Admission form", s.fromForm ?? "—"]]} /></Card>
            <Card title="Admission details"><ProfileView e={s.profile?.extra} flags={s.profile} current={s.profile?.currentSchool} previous={s.profile?.previousSchools ?? []} placeOfBirth={s.profile?.placeOfBirth} passport={s.profile?.passport} /></Card>
            <Card title={`Siblings in school (${siblings.length})`} className="lg:col-span-2">
              {siblings.length ? <div className="flex flex-wrap gap-2">{siblings.map((x) => <Link key={x.id} to="/staff/student/$id" params={{ id: x.id }} className="rounded-2xl border px-3 py-2 text-sm hover:bg-muted"><b className="font-mono text-primary">{x.id}</b> · {fullName(x)} · {x.className}</Link>)}</div> : <Empty />}
            </Card>
          </div>
        )}

        {tab === "Fees" && (
          <div className="space-y-5">
            <Card title="Forwarded fees">
              <DataTable rowKey={(r) => r.inv.id} rows={dues.rows} empty="No fees forwarded yet" cols={[
                { label: "Month", cell: (r) => monthLabel(r.inv.month) },
                { label: "Fee", cell: (r) => <b className="text-primary">{r.inv.typeName}</b>, primary: true },
                { label: "Amount", cell: (r) => taka(r.inv.amount) },
                { label: "Discount", cell: (r) => r.discount ? taka(r.discount) : "—" },
                { label: "Paid", cell: (r) => taka(r.paid) },
                { label: "Due", cell: (r) => <Pill tone={r.due ? "danger" : "success"}>{r.due ? taka(r.due) : "Paid"}</Pill> },
              ]} />
            </Card>
            <div className="grid gap-5 lg:grid-cols-2">
              <Card title={`Payments (${pays.length})`}>
                <DataTable rowKey={(p) => p.id} rows={pays} empty="No payments yet" cols={[
                  { label: "Receipt", cell: (p) => <b className="text-primary">{p.receiptNo}</b>, primary: true },
                  { label: "Date", cell: (p) => fmtDate(p.date) }, { label: "Mode", cell: (p) => p.mode },
                  { label: "Amount", cell: (p) => taka(p.total) },
                  { label: "Status", cell: (p) => <Pill tone={p.status === "Approved" ? "success" : p.status === "Rejected" ? "danger" : "brand"}>{p.status}</Pill> },
                ]} />
              </Card>
              <Card title={`Discounts & aid (${discounts.length})`}>
                <DataTable rowKey={(d) => d.id} rows={discounts} empty="No discounts" cols={[
                  { label: "Type", cell: (d) => <b className="text-primary">{d.typeName}</b>, primary: true },
                  { label: "On", cell: (d) => d.applicableFor }, { label: "Value", cell: (d) => d.mode === "%" ? `${d.value}%` : taka(d.value) },
                  { label: "Status", cell: (d) => <Pill tone={d.status === "Approved" ? "success" : "brand"}>{d.status}</Pill> },
                ]} />
              </Card>
            </div>
          </div>
        )}

        {tab === "Attendance" && (
          <Card title="Attendance history">
            {!att.length ? <Empty /> : <div className="grid grid-cols-4 gap-2 sm:grid-cols-8 lg:grid-cols-12">{att.map((a) => (
              <div key={a.date} title={fmtDate(a.date)} className={`rounded-xl p-2 text-center text-xs ${a.mark === "P" ? "bg-success-soft text-success" : a.mark === "L" ? "bg-brand/15 text-primary" : "bg-destructive/10 text-destructive"}`}>
                <b className="block text-sm">{a.mark}</b>{a.date.slice(5)}
              </div>))}</div>}
          </Card>
        )}

        {tab === "Academics" && (
          <div className="grid gap-5 lg:grid-cols-5">
            <Card title="Marks" className="lg:col-span-3">
              <DataTable rowKey={(m) => m.t.id} rows={marks} empty="No marks yet" cols={[
                { label: "Date", cell: (m) => fmtDate(m.t.date) },
                { label: "Work", cell: (m) => <span><b className="text-primary">{m.t.title}</b><span className="block text-xs text-muted-foreground">{m.t.kind} · {m.t.subject} · {m.t.term}</span></span>, primary: true },
                { label: "Marks", cell: (m) => <Pill tone={m.got / m.t.fullMarks >= 0.6 ? "success" : "danger"}>{m.got}/{m.t.fullMarks}</Pill> },
              ]} />
            </Card>
            <Card title="Diary" className="lg:col-span-2">
              {!diary.length ? <Empty /> : <ul className="space-y-2">{diary.slice(0, 20).map((d) => <li key={d.id} className="rounded-2xl border-l-4 border-brand bg-muted/40 px-3 py-2 text-sm"><span className="text-xs text-muted-foreground">{fmtDate(d.date)} · {d.subject}</span><p>{d.note}</p></li>)}</ul>}
            </Card>
          </div>
        )}

        {tab === "Hifz & Arabic" && (
          <Card title={`Halaqa: ${halaqas.map((h) => `${h.program} ${h.number}`).join(", ") || "not assigned"}`}>
            <DataTable rowKey={(d) => d.program + d.date} rows={daily} empty="No daily progress yet" cols={[
              { label: "Date", cell: (d) => fmtDate(d.date), primary: true },
              { label: "Program", cell: (d) => <Pill tone="brand">{d.program}</Pill> },
              { label: "Daily", cell: (d) => d.rows[id]!.daily || "—" }, { label: "Previous", cell: (d) => d.rows[id]!.previous || "—" },
              { label: "Old", cell: (d) => d.rows[id]!.old || "—" }, { label: "Note", cell: (d) => d.rows[id]!.note || "—" },
            ]} />
          </Card>
        )}

        {tab === "Clubs & Library" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Clubs">{clubs.length ? <div className="flex flex-wrap gap-2">{clubs.map((c) => <Pill key={c.clubId} tone={c.active ? "brand" : "neutral"}>{c.name} · since {fmtDate(c.since)}</Pill>)}</div> : <Empty />}</Card>
            <Card title={<span className="flex items-center gap-2"><Library className="size-4" /> Library</span> as unknown as string}>
              <DataTable rowKey={(i) => i.id} rows={loans} empty="No books borrowed" cols={[
                { label: "Item", cell: (i) => <b className="text-primary">{item(i.itemId)}</b>, primary: true },
                { label: "Issued", cell: (i) => fmtDate(i.issueDate) },
                { label: "Status", cell: (i) => i.returnedOn ? <Pill tone="success">Returned{i.fine ? ` · fine ${taka(i.fine)}` : ""}</Pill> : <Pill tone="danger">Due {fmtDate(i.dueDate)}</Pill> },
              ]} />
              {buys.length > 0 && <p className="mt-3 text-sm text-muted-foreground">Bought {buys.length} item(s) · {taka(buys.reduce((a, b) => a + b.amount, 0))}</p>}
            </Card>
          </div>
        )}

        {tab === "Records" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Card title={`Incidents (${incidents.length})`}>
              {!incidents.length ? <Empty /> : <ul className="space-y-2">{incidents.map((x) => <li key={x.id} className="flex gap-3 rounded-2xl border p-3 text-sm"><ShieldAlert className="size-5 shrink-0 text-destructive" /><span><b className="text-primary">{x.title}</b> · {fmtDate(x.date)}<span className="block text-muted-foreground">{x.description}</span>{x.action && <span className="block text-xs">Action: {x.action}</span>}</span></li>)}</ul>}
            </Card>
            <Card title="Exit & TC">
              {!exits.length && !tcs.length ? <Empty /> : <ul className="space-y-2 text-sm">
                {exits.map((x) => <li key={x.id} className="rounded-2xl border p-3">Exit {fmtDate(x.exitDate)} · <Pill>{x.status}</Pill><span className="block text-muted-foreground">{x.reason}</span></li>)}
                {tcs.map((x) => <li key={x.id} className="rounded-2xl border p-3">TC request {fmtDate(x.requestedOn)} · <Pill>{x.status}</Pill>{x.certNo && <span className="block text-xs">Certificate {x.certNo}</span>}</li>)}
              </ul>}
            </Card>
          </div>
        )}
      </div>
    </RequirePerm>
  );
}

function KV({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>;
}
function Empty() { return <p className="py-6 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>; }
