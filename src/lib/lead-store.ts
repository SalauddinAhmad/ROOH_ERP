// Admission leads (Facebook ads, website, walk-in, referral …) from first contact to admission.
// Demo store in localStorage, synced across open tabs. The real server must receive Facebook leads via a
// verified webhook, apply the same validation/dedupe rules and keep every activity as an append-only log.
import { useSyncExternalStore } from "react";
import { getStudents } from "./student-store";

export const LEAD_SOURCES = [
  "Facebook Ads",
  "Instagram",
  "Website",
  "Google",
  "Walk-in",
  "Phone call",
  "Referral",
  "Event",
  "Other",
] as const;
export const STAGES = [
  "New",
  "Contacted",
  "Interested",
  "Visit scheduled",
  "Visited",
  "Applied",
  "Admitted",
  "Lost",
] as const;
export const ACTIVITY = ["Call", "SMS", "WhatsApp", "Email", "Meeting / Visit", "Note"] as const;
export const OUTCOMES = [
  "Answered",
  "No answer",
  "Busy",
  "Call back later",
  "Interested",
  "Not interested",
  "Sent",
  "Done",
] as const;
export type Stage = (typeof STAGES)[number];

export interface LeadActivity {
  id: string;
  at: string;
  kind: (typeof ACTIVITY)[number] | "Stage" | "Import" | "Created";
  outcome: string;
  note: string;
  by: string;
}
export interface Lead {
  id: string;
  createdAt: string;
  source: (typeof LEAD_SOURCES)[number];
  campaign: string;
  guardian: string;
  phone: string;
  email: string;
  child: string;
  classWanted: string;
  area: string;
  stage: Stage;
  assignedTo: string;
  nextFollowUp: string;
  lostReason: string;
  applicantId: string;
  studentId: string;
  activities: LeadActivity[];
}
interface State {
  leads: Lead[];
}

const KEY = "rooh-lead-store-v1";
const iso = () => new Date().toISOString();
const seed = (): State => ({
  leads: [
    {
      id: "LD-1001",
      createdAt: "2026-10-01T09:12:00.000Z",
      source: "Facebook Ads",
      campaign: "Admission 2027 – Uttara",
      guardian: "Nusrat Jahan",
      phone: "01711223344",
      email: "",
      child: "Ayaan",
      classWanted: "KG",
      area: "Uttara Sector 11",
      stage: "Contacted",
      assignedTo: "EMP-001",
      nextFollowUp: "2026-10-08",
      lostReason: "",
      applicantId: "",
      studentId: "",
      activities: [
        {
          id: "A1",
          at: "2026-10-01T09:12:00.000Z",
          kind: "Import",
          outcome: "",
          note: "Imported from Facebook lead form",
          by: "EMP-001",
        },
        {
          id: "A2",
          at: "2026-10-02T05:30:00.000Z",
          kind: "Call",
          outcome: "Call back later",
          note: "Asked to call after 5 PM",
          by: "EMP-001",
        },
      ],
    },
    {
      id: "LD-1002",
      createdAt: "2026-10-03T11:00:00.000Z",
      source: "Walk-in",
      campaign: "",
      guardian: "Kamal Hossain",
      phone: "01819998877",
      email: "kamal@example.com",
      child: "Raiyan",
      classWanted: "Grade 2",
      area: "Uttara Sector 7",
      stage: "Visit scheduled",
      assignedTo: "EMP-001",
      nextFollowUp: "2026-10-09",
      lostReason: "",
      applicantId: "",
      studentId: "",
      activities: [
        {
          id: "A3",
          at: "2026-10-03T11:00:00.000Z",
          kind: "Created",
          outcome: "",
          note: "Visited front desk",
          by: "EMP-000",
        },
      ],
    },
  ],
});

let state: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return seed();
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...seed(), ...JSON.parse(raw) } : seed();
  } catch {
    state = seed();
  }
  return state!;
}
function set(fn: (s: State) => State) {
  state = fn(load());
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}
// Live updates: another open tab/device-window saving leads refreshes this one instantly.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      state = null;
      listeners.forEach((l) => l());
    }
  });
}
const SERVER = seed();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export function useLeads<T>(sel: (s: State) => T): T {
  return sel(useSyncExternalStore(subscribe, load, () => SERVER));
}
export const getLeads = () => load();
export function __resetLeads() {
  state = null;
  if (typeof localStorage !== "undefined") localStorage.removeItem(KEY);
}

// ---------- rules ----------
type R = string | null;
const uid = (p: string) =>
  `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
/** Normalises any BD mobile (+880 / 880 / 0, spaces, dashes) to 01XXXXXXXXX, or "" when invalid. */
export function normPhone(p: string): string {
  const d = p.replace(/[^\d]/g, "");
  const local = d.startsWith("880")
    ? `0${d.slice(3)}`
    : d.length === 10 && d.startsWith("1")
      ? `0${d}`
      : d;
  return /^01[3-9]\d{8}$/.test(local) ? local : "";
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const nextId = (s: State) =>
  `LD-${Math.max(1000, ...s.leads.map((l) => Number(l.id.slice(3)) || 0)) + 1}`;
export const duplicateOf = (phone: string, exceptId?: string) =>
  load().leads.find((l) => l.phone === normPhone(phone) && l.id !== exceptId);

export type LeadInput = Pick<
  Lead,
  | "source"
  | "campaign"
  | "guardian"
  | "phone"
  | "email"
  | "child"
  | "classWanted"
  | "area"
  | "assignedTo"
  | "nextFollowUp"
> & { id?: string | undefined };

function check(x: LeadInput): R {
  if (!LEAD_SOURCES.includes(x.source)) return "Choose the lead source";
  if (!x.guardian.trim() || x.guardian.length > 80) return "Enter the guardian name (max 80)";
  if (!normPhone(x.phone)) return "Enter a valid Bangladesh mobile number";
  if (x.email && (!EMAIL.test(x.email) || x.email.length > 120)) return "Enter a valid email";
  if (x.nextFollowUp && !DATE.test(x.nextFollowUp)) return "Choose a valid follow-up date";
  for (const [k, v] of [
    ["campaign", x.campaign],
    ["child", x.child],
    ["class", x.classWanted],
    ["area", x.area],
  ] as const)
    if (v.length > 120) return `${k} is too long`;
  return null;
}
const act = (kind: LeadActivity["kind"], note: string, by: string, outcome = ""): LeadActivity => ({
  id: uid("A"),
  at: iso(),
  kind,
  outcome,
  note: note.slice(0, 1000),
  by,
});
const patch = (id: string, fn: (l: Lead) => Lead) =>
  set((s) => ({ ...s, leads: s.leads.map((l) => (l.id === id ? fn(l) : l)) }));

export const leads = {
  save(x: LeadInput, by: string): R {
    const err = check(x);
    if (err) return err;
    const phone = normPhone(x.phone);
    const dup = duplicateOf(phone, x.id);
    if (dup) return `This number already belongs to lead ${dup.id} (${dup.guardian})`;
    const clean = {
      ...x,
      phone,
      guardian: x.guardian.trim(),
      email: x.email.trim(),
      campaign: x.campaign.trim(),
      child: x.child.trim(),
      classWanted: x.classWanted.trim(),
      area: x.area.trim(),
    };
    if (x.id) {
      if (!load().leads.some((l) => l.id === x.id)) return "Lead not found";
      patch(x.id, (l) => ({ ...l, ...clean, id: l.id }));
    } else {
      set((s) => ({
        ...s,
        leads: [
          {
            ...clean,
            id: nextId(s),
            createdAt: iso(),
            stage: "New",
            lostReason: "",
            applicantId: "",
            studentId: "",
            activities: [act("Created", "Lead added", by)],
          },
          ...s.leads,
        ],
      }));
    }
    return null;
  },
  log(
    id: string,
    kind: (typeof ACTIVITY)[number],
    outcome: string,
    note: string,
    by: string,
    nextFollowUp?: string,
  ): R {
    const l = load().leads.find((o) => o.id === id);
    if (!l) return "Lead not found";
    if (!ACTIVITY.includes(kind)) return "Choose the activity type";
    if (outcome && !(OUTCOMES as readonly string[]).includes(outcome))
      return "Choose a valid outcome";
    if (kind === "Note" && !note.trim()) return "Write the note";
    if (nextFollowUp && !DATE.test(nextFollowUp)) return "Choose a valid follow-up date";
    patch(id, (o) => ({
      ...o,
      stage: o.stage === "New" && kind !== "Note" ? "Contacted" : o.stage,
      nextFollowUp: nextFollowUp ?? o.nextFollowUp,
      activities: [act(kind, note.trim(), by, outcome), ...o.activities],
    }));
    return null;
  },
  move(
    id: string,
    stage: Stage,
    by: string,
    opts: { lostReason?: string; applicantId?: string; studentId?: string } = {},
  ): R {
    const l = load().leads.find((o) => o.id === id);
    if (!l) return "Lead not found";
    if (!STAGES.includes(stage)) return "Unknown stage";
    if (l.stage === stage) return null;
    if (l.stage === "Admitted") return "An admitted lead is closed";
    let { applicantId = l.applicantId, studentId = l.studentId } = opts;
    applicantId = applicantId.trim();
    studentId = studentId.trim().toUpperCase();
    const st = getStudents();
    if (stage === "Lost" && !opts.lostReason?.trim()) return "Give the reason this lead was lost";
    if (stage === "Applied" && !st.applicants.some((a) => a.formNo === applicantId))
      return "Enter a valid admission Form No from Admissions";
    if (stage === "Admitted" && !st.students.some((s) => s.id === studentId))
      return "Enter the Student ID given at admission";
    patch(id, (o) => ({
      ...o,
      stage,
      applicantId,
      studentId,
      lostReason: stage === "Lost" ? opts.lostReason!.trim().slice(0, 300) : "",
      activities: [
        act(
          "Stage",
          `${o.stage} → ${stage}${stage === "Lost" ? ` · ${opts.lostReason!.trim()}` : ""}${stage === "Admitted" ? ` · Student ID ${studentId}` : ""}`,
          by,
        ),
        ...o.activities,
      ],
    }));
    return null;
  },
  remove(id: string) {
    set((s) => ({ ...s, leads: s.leads.filter((l) => l.id !== id) }));
  },

  /** Imports CSV text (Facebook Lead Ads export or any sheet). Skips invalid rows and duplicate numbers. */
  importCsv(
    text: string,
    source: Lead["source"],
    by: string,
  ): { added: number; duplicates: number; invalid: number; error?: string } {
    if (text.length > 2_000_000)
      return { added: 0, duplicates: 0, invalid: 0, error: "File is larger than 2 MB" };
    const rows = parseCsv(text);
    if (rows.length < 2)
      return { added: 0, duplicates: 0, invalid: 0, error: "No rows found in the file" };
    if (rows.length > 2001)
      return { added: 0, duplicates: 0, invalid: 0, error: "Import at most 2,000 leads at a time" };
    const head = rows[0]!.map((h) =>
      h
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_"),
    );
    const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
    const ix = {
      name: col("full_name", "name", "guardian", "guardian_name", "parent_name"),
      phone: col("phone_number", "phone", "mobile", "mobile_number", "contact"),
      email: col("email", "email_address"),
      child: col("child_name", "student_name", "child"),
      cls: col("class", "class_wanted", "grade", "which_class"),
      area: col("area", "city", "address", "location"),
      campaign: col("campaign_name", "campaign", "ad_name", "form_name"),
      created: col("created_time", "date", "created_at"),
    };
    if (ix.name < 0 || ix.phone < 0)
      return {
        added: 0,
        duplicates: 0,
        invalid: 0,
        error: "File needs a name column and a phone column",
      };
    const s = load();
    const seen = new Set(s.leads.map((l) => l.phone));
    let n = Math.max(1000, ...s.leads.map((l) => Number(l.id.slice(3)) || 0));
    const out: Lead[] = [];
    let duplicates = 0,
      invalid = 0;
    const get = (r: string[], i: number) =>
      i >= 0
        ? (r[i] ?? "")
            .trim()
            .replace(/^[=+\-@]+/, "")
            .slice(0, 120)
        : "";
    for (const r of rows.slice(1)) {
      if (r.every((c) => !c.trim())) continue;
      const guardian = get(r, ix.name);
      const phone = normPhone(get(r, ix.phone));
      const email = get(r, ix.email);
      if (!guardian || !phone || (email && !EMAIL.test(email))) {
        invalid++;
        continue;
      }
      if (seen.has(phone)) {
        duplicates++;
        continue;
      }
      seen.add(phone);
      const created = Date.parse(get(r, ix.created));
      out.push({
        id: `LD-${++n}`,
        createdAt: Number.isNaN(created) ? iso() : new Date(created).toISOString(),
        source,
        campaign: get(r, ix.campaign),
        guardian,
        phone,
        email,
        child: get(r, ix.child),
        classWanted: get(r, ix.cls),
        area: get(r, ix.area),
        stage: "New",
        assignedTo: by,
        nextFollowUp: "",
        lostReason: "",
        applicantId: "",
        studentId: "",
        activities: [act("Import", `Imported from ${source} file`, by)],
      });
    }
    if (out.length) set((st) => ({ ...st, leads: [...out.reverse(), ...st.leads] }));
    return { added: out.length, duplicates, invalid };
  },
};

/** RFC 4180 CSV parser (quotes, escaped quotes, CRLF, BOM). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]!;
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === "," || ch === "\t") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export const stats = (list: Lead[], today = new Date().toISOString().slice(0, 10)) => {
  const admitted = list.filter((l) => l.stage === "Admitted").length;
  const closed = admitted + list.filter((l) => l.stage === "Lost").length;
  return {
    total: list.length,
    fresh: list.filter((l) => l.stage === "New").length,
    admitted,
    due: list.filter(
      (l) =>
        l.nextFollowUp && l.nextFollowUp <= today && l.stage !== "Admitted" && l.stage !== "Lost",
    ).length,
    conversion: closed ? Math.round((admitted / list.length) * 100) : 0,
  };
};
