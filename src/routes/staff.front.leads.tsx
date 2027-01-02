import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type FormEvent } from "react";
import {
  BellRing,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Target,
  Trash2,
  TrendingUp,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "@/components/app/ui";
import { DateField } from "@/components/app/DateField";
import { FrontGate } from "@/components/app/front-ui";
import { report, sBtn, ServerState, sInput } from "@/components/app/settings-ui";
import { useEmployee } from "@/lib/session";
import {
  ACTIVITY,
  LEAD_SOURCES,
  OUTCOMES,
  STAGES,
  leadStats,
  type Lead,
  type Stage,
} from "@/lib/lead-rules";
import { leads, refreshLeads, useLeadData, type LeadDraft } from "@/lib/lead-client";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/front/leads")({
  head: () => ({
    meta: [{ title: "Admission Leads — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <Page />
    </FrontGate>
  ),
});

const stageTone = (s: Stage) =>
  s === "Admitted" ? "success" : s === "Lost" ? "danger" : s === "New" ? "brand" : "info";
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const blank = (by: string): LeadDraft => ({
  source: "Facebook Ads",
  campaign: "",
  guardian: "",
  phone: "",
  email: "",
  child: "",
  classWanted: "",
  area: "",
  assignedTo: by,
  nextFollowUp: "",
});

function Page() {
  const me = useEmployee();
  const { data, failed } = useLeadData();
  const all = useMemo(() => data?.leads ?? [], [data]);
  const staff = data?.staff ?? [];
  const name = (id: string) => staff.find((s) => s.id === id)?.name ?? id;
  const [stage, setStage] = useState<Stage | "All" | "Due">("All");
  const [source, setSource] = useState("All");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<LeadDraft | null>(null);
  const t = today();
  const st = leadStats(all, t);
  /** A figure is shown only once the server has answered. */
  const figure = (value: string) => (data ? value : "—");
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all.filter(
      (l) =>
        (stage === "All" ||
          (stage === "Due"
            ? l.nextFollowUp && l.nextFollowUp <= t && l.stage !== "Admitted" && l.stage !== "Lost"
            : l.stage === stage)) &&
        (source === "All" || l.source === source) &&
        (!s ||
          `${l.id} ${l.guardian} ${l.phone} ${l.child} ${l.campaign} ${l.area}`
            .toLowerCase()
            .includes(s)),
    );
  }, [all, stage, source, q, t]);
  const open = all.find((l) => l.id === openId) ?? null;
  if (!me) return null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Admission Leads"
        subtitle="Every enquiry from Facebook, website, walk-in or referral — tracked from first call to admission"
        action={
          <button
            disabled={!data}
            onClick={() => setForm(blank(me.id))}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground shadow-soft disabled:opacity-50"
          >
            <Plus className="size-4" /> New lead
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Target}
          label="Total leads"
          value={figure(String(st.total))}
          sub={data ? `${st.fresh} new` : ""}
          tone="brand"
        />
        <StatCard
          icon={BellRing}
          label="Follow-ups due"
          value={figure(String(st.due))}
          tone={st.due ? "danger" : "default"}
        />
        <StatCard
          icon={UserPlus}
          label="Admitted"
          value={figure(String(st.admitted))}
          tone="success"
        />
        <StatCard icon={TrendingUp} label="Conversion" value={figure(`${st.conversion}%`)} />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {(["All", "Due", ...STAGES] as const).map((s) => {
          const n =
            s === "All"
              ? all.length
              : s === "Due"
                ? st.due
                : all.filter((l) => l.stage === s).length;
          return (
            <button
              key={s}
              onClick={() => setStage(s)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${stage === s ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-brand"}`}
            >
              {s === "Due" ? "Follow-up due" : s} · {figure(String(n))}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card
          title="Leads"
          className="xl:col-span-2"
          action={
            <div className="flex gap-2">
              <select
                aria-label="Source"
                className={`${sInput} h-9 w-36`}
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option>All</option>
                {LEAD_SOURCES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <input
                  aria-label="Search leads"
                  className={`${sInput} h-9 w-44 pl-9`}
                  placeholder="Name, phone, ID…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
            </div>
          }
        >
          <ul className="divide-y">
            {rows.map((l) => (
              <li key={l.id}>
                <button
                  onClick={() => setOpenId(l.id)}
                  className="flex w-full items-center gap-3 py-3 text-left hover:bg-muted/40"
                >
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-accent-foreground">
                    {l.guardian.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {l.guardian}{" "}
                      <span className="font-mono text-xs text-muted-foreground">{l.id}</span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {l.phone} · {l.source}
                      {l.campaign && ` · ${l.campaign}`}
                      {l.classWanted && ` · ${l.classWanted}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <Pill tone={stageTone(l.stage)}>{l.stage}</Pill>
                    {l.nextFollowUp && l.stage !== "Admitted" && l.stage !== "Lost" && (
                      <p
                        className={`mt-1 text-[11px] ${l.nextFollowUp <= t ? "font-semibold text-destructive" : "text-muted-foreground"}`}
                      >
                        Follow-up {l.nextFollowUp}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {!data ? (
            <ServerState failed={failed} onRetry={() => void refreshLeads()} />
          ) : (
            !rows.length && (
              <p className="py-8 text-center text-sm text-muted-foreground">No leads match</p>
            )
          )}
        </Card>
        <ImportCard />
      </div>

      {form && <LeadForm init={form} staff={staff} onClose={() => setForm(null)} />}
      {open && (
        <LeadPanel
          key={open.id}
          lead={open}
          staffName={name}
          onEdit={() => {
            setForm({ ...open });
            setOpenId(null);
          }}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

function ImportCard() {
  const [source, setSource] = useState<Lead["source"]>("Facebook Ads");
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Import leads">
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Upload the CSV exported from Facebook Lead Ads (Meta Business Suite → Leads → Download) or
          any sheet with <b>name</b> and <b>phone</b> columns. Duplicate numbers are skipped.
        </p>
        <select
          aria-label="Import source"
          className={sInput}
          value={source}
          onChange={(e) => setSource(e.target.value as Lead["source"])}
        >
          {LEAD_SOURCES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <label className={`${sBtn} inline-flex cursor-pointer items-center justify-center gap-2`}>
          <Upload className="size-4" /> {busy ? "Importing…" : "Choose CSV file"}
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (f.size > 2_000_000) {
                report("File is larger than 2 MB", "");
                return;
              }
              setBusy(true);
              const r = await leads.importCsv(await f.text(), source);
              setBusy(false);
              if ("error" in r) report(r.error, "");
              else
                report(
                  null,
                  `${r.added} added · ${r.duplicates} duplicates · ${r.invalid} invalid skipped`,
                );
            }}
          />
        </label>
        <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          Automatic live sync from Facebook needs the school server to receive Meta's lead webhook.
          Until then, import the CSV.
        </p>
      </div>
    </Card>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex justify-end bg-foreground/30 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="h-full w-full max-w-xl overflow-y-auto bg-background p-6 shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-primary">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 hover:bg-muted"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function LeadForm({
  init,
  staff,
  onClose,
}: {
  init: LeadDraft;
  staff: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  const up = (k: keyof LeadDraft) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const problem = await leads.save(f);
    setBusy(false);
    if (report(problem, f.id ? "Lead updated" : "Lead added")) onClose();
  };
  const field = (k: keyof LeadDraft, label: string, extra: Record<string, unknown> = {}) => (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <input
        className={sInput}
        maxLength={120}
        value={String(f[k] ?? "")}
        onChange={up(k)}
        {...extra}
      />
    </label>
  );
  return (
    <Modal title={f.id ? `Edit ${f.id}` : "New lead"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Source *</span>
          <select className={sInput} value={f.source} onChange={up("source")}>
            {LEAD_SOURCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {field("campaign", "Campaign / ad")}
        {field("guardian", "Guardian name *", { maxLength: 80 })}
        {field("phone", "Mobile *", {
          type: "tel",
          inputMode: "tel",
          placeholder: "01XXXXXXXXX",
          maxLength: 16,
        })}
        {field("email", "Email", { type: "email" })}
        {field("child", "Child name")}
        {field("classWanted", "Class wanted")}
        {field("area", "Area")}
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Assigned to</span>
          <select className={sInput} value={f.assignedTo} onChange={up("assignedTo")}>
            {!f.assignedTo && <option value="">Not assigned</option>}
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <DateField
          label="Next follow-up"
          value={f.nextFollowUp}
          onChange={(v) => setF({ ...f, nextFollowUp: v })}
        />
        <button disabled={busy} className={`${sBtn} sm:col-span-2`}>
          {f.id ? "Save changes" : "Add lead"}
        </button>
      </form>
    </Modal>
  );
}

function LeadPanel({
  lead: l,
  staffName,
  onEdit,
  onClose,
}: {
  lead: Lead;
  staffName: (id: string) => string;
  onEdit: () => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<(typeof ACTIVITY)[number]>("Call");
  const [outcome, setOutcome] = useState("");
  const [note, setNote] = useState("");
  const [follow, setFollow] = useState("");
  const [to, setTo] = useState<Stage>(l.stage);
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const closed = l.stage === "Admitted";
  const wa = `https://wa.me/88${l.phone}`;
  const log = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const problem = await leads.log(l.id, kind, outcome, note, follow);
    setBusy(false);
    if (report(problem, "Activity saved")) {
      setNote("");
      setOutcome("");
      setFollow("");
    }
  };
  const move = async (e: FormEvent) => {
    e.preventDefault();
    const opts =
      to === "Lost"
        ? { lostReason: extra }
        : to === "Applied"
          ? { applicantId: extra }
          : to === "Admitted"
            ? { studentId: extra }
            : {};
    setBusy(true);
    const problem = await leads.move(l.id, to, opts);
    setBusy(false);
    if (report(problem, `Moved to ${to}`)) setExtra("");
  };
  const remove = async () => {
    if (!confirm(`Delete lead ${l.id} and its history?`)) return;
    setBusy(true);
    const problem = await leads.remove(l.id);
    setBusy(false);
    if (report(problem, "Lead deleted")) onClose();
  };
  return (
    <Modal title={`${l.guardian} · ${l.id}`} onClose={onClose}>
      <div className="space-y-5">
        <div className="rounded-2xl bg-hero p-4 text-cream">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-bold">{l.guardian}</p>
              <p className="text-sm opacity-80">
                {l.phone}
                {l.email && ` · ${l.email}`}
              </p>
            </div>
            <Pill tone={stageTone(l.stage)}>{l.stage}</Pill>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={`tel:${l.phone}`}
              onClick={() => setKind("Call")}
              className="inline-flex items-center gap-1.5 rounded-full bg-cream/15 px-3 py-1.5 text-sm font-semibold"
            >
              <Phone className="size-4" /> Call
            </a>
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setKind("WhatsApp")}
              className="inline-flex items-center gap-1.5 rounded-full bg-cream/15 px-3 py-1.5 text-sm font-semibold"
            >
              <MessageCircle className="size-4" /> WhatsApp
            </a>
            <a
              href={`sms:${l.phone}`}
              onClick={() => setKind("SMS")}
              className="inline-flex items-center gap-1.5 rounded-full bg-cream/15 px-3 py-1.5 text-sm font-semibold"
            >
              <MessageCircle className="size-4" /> SMS
            </a>
            <button
              onClick={onEdit}
              className="rounded-full bg-cream/15 px-3 py-1.5 text-sm font-semibold"
            >
              Edit
            </button>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-sm">
          {[
            ["Source", l.source],
            ["Campaign", l.campaign],
            ["Child", l.child],
            ["Class wanted", l.classWanted],
            ["Area", l.area],
            ["Assigned to", staffName(l.assignedTo)],
            ["Next follow-up", l.nextFollowUp],
            ["Admission Form No", l.applicantId],
            ["Student ID", l.studentId],
            ["Lost reason", l.lostReason],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-semibold text-muted-foreground">{k}</dt>
                <dd className="break-words">{v}</dd>
              </div>
            ))}
        </dl>

        {!closed && (
          <Card title="Log a call or message">
            <form onSubmit={log} className="grid gap-3 sm:grid-cols-2">
              <select
                aria-label="Activity"
                className={sInput}
                value={kind}
                onChange={(e) => setKind(e.target.value as (typeof ACTIVITY)[number])}
              >
                {ACTIVITY.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              <select
                aria-label="Outcome"
                className={sInput}
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
              >
                <option value="">Outcome</option>
                {OUTCOMES.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              <textarea
                aria-label="Note"
                className={`${sInput} h-20 py-2 sm:col-span-2`}
                maxLength={1000}
                placeholder="What was discussed?"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <DateField label="Next follow-up" value={follow} onChange={setFollow} min={today()} />
              <button disabled={busy} className={`${sBtn} self-end`}>
                Save activity
              </button>
            </form>
          </Card>
        )}

        {!closed && (
          <Card title="Move stage">
            <form onSubmit={move} className="grid gap-3 sm:grid-cols-2">
              <select
                aria-label="Stage"
                className={sInput}
                value={to}
                onChange={(e) => {
                  setTo(e.target.value as Stage);
                  setExtra("");
                }}
              >
                {STAGES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {(to === "Lost" || to === "Applied" || to === "Admitted") && (
                <input
                  aria-label="Stage detail"
                  className={sInput}
                  maxLength={300}
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  placeholder={
                    to === "Lost"
                      ? "Reason lost"
                      : to === "Applied"
                        ? "Applicant ID"
                        : "Student ID (e.g. RIS-2026-001)"
                  }
                />
              )}
              <button disabled={busy} className={`${sBtn} sm:col-span-2`}>
                Update stage
              </button>
            </form>
          </Card>
        )}

        <Card title={`Timeline · ${l.activities.length}`}>
          <ol className="relative space-y-4 border-l pl-5">
            {[...l.activities]
              .sort((x, y) => y.at.localeCompare(x.at))
              .map((a) => (
                <li key={a.id} className="relative">
                  <span className="absolute -left-[27px] top-1 size-3 rounded-full bg-brand ring-4 ring-background" />
                  <p className="text-sm font-semibold">
                    {a.kind}
                    {a.outcome && (
                      <span className="font-normal text-muted-foreground"> · {a.outcome}</span>
                    )}
                  </p>
                  {a.note && <p className="whitespace-pre-wrap break-words text-sm">{a.note}</p>}
                  <p className="text-xs text-muted-foreground">
                    {when(a.at)} · {staffName(a.by)}
                  </p>
                </li>
              ))}
          </ol>
        </Card>

        <button
          disabled={busy}
          onClick={() => void remove()}
          className="inline-flex items-center gap-1.5 text-sm text-destructive disabled:opacity-50"
        >
          <Trash2 className="size-4" /> Delete lead
        </button>
      </div>
    </Modal>
  );
}
