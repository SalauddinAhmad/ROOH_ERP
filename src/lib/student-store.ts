// Admissions & Students store kept in this browser (localStorage). Starts with no records.
// Student records are saved on the server first (saveStudentOnServer) and cached here; the server enforces module.students.
import { createBrowserStore } from "./browser-store";
import { type WithArchive } from "./archive";
import { today } from "./dates";
import { listApplicantsFn, saveApplicantFn } from "./applicant-records.functions";
import { listStudentsFn, saveStudentFn } from "./student-records.functions";
import {
  addHouseFn,
  addIncidentFn,
  addSoldFormFn,
  approveHouseFn,
  decideExitFn,
  decideTcFn,
  loadStudentDeskFn,
  removeHouseFn,
  requestExitFn,
  requestTcFn,
  saveCertSettingsFn,
} from "./student-desk.functions";
import { planLegacyUpload, type LegacyUploadReport } from "./legacy-upload-rules";

export const CLASSES = [
  "PG",
  "Nursery",
  "KG",
  ...Array.from({ length: 10 }, (_, i) => `Grade ${i + 1}`),
] as const;
export const SECTIONS_LIST = ["A", "B", "C"] as const;
export const SESSIONS = ["2025-2026", "2026-2027", "2027-2028", "2028-2029", "2029-2030"] as const;
export const RELIGIONS = ["Islam", "Hinduism", "Buddhism", "Christianity"] as const;
export const GENDERS = ["Male", "Female", "Other"] as const;
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"] as const;
export const MEDIUMS = ["Bangla", "English", "Arabic"] as const;
/** Extra admission-form details from the old ERP; all optional so older records stay valid. */
export interface ApplicantExtra {
  bloodGroup: string;
  hand: string;
  fatherOccupation: string;
  fatherNid: string;
  motherOccupation: string;
  motherNid: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianAddress: string;
  languages: string[];
  specialNeedsNote: string;
  medicalNote: string;
  siblingNote: string;
}
export const PAYMENT_MODES = ["Cash", "Bank", "Other"] as const;
export const CURRENT_SESSION = "2026-2027";

/** Uploaded files are only described (name/size/type) until the school's server stores them. */
export interface FileMeta {
  name: string;
  size: number;
  type: string;
  url?: string | undefined;
  dataUrl?: string | undefined;
}
export interface Campus {
  branchId: string;
  buildingId: string;
}

export interface SoldForm extends Campus {
  formNo: string;
  session: string;
  classFor: string;
  firstName: string;
  lastName: string;
  gender: string;
  dob: string;
  fatherPhone: string;
  motherPhone: string;
  soldDate: string;
  price: number;
  paymentMode: string;
}
export interface SchoolHistory {
  name: string;
  startDate: string;
  finishDate: string;
  fromClass: string;
  toClass: string;
  medium: string;
}
export interface TestResult {
  date: string;
  subjects: { name: string; obtained: number; total: number }[];
  sheet?: FileMeta | undefined;
  sheetPdf?: FileMeta | undefined;
  approvedClass: string;
  coordComment: string;
  arabicComment: string;
  supervisorComment: string;
}
export type ApplicantStatus = "Pending" | "Eligible" | "Not Eligible" | "Admitted";
export interface Applicant extends Campus {
  formNo: string;
  session: string;
  submittedOn: string;
  classFor: string;
  firstName: string;
  lastName: string;
  dob: string;
  gender: string;
  placeOfBirth: string;
  nationality: string;
  religion: string;
  birthCert: string;
  passport: string;
  photo?: FileMeta | undefined;
  fatherName: string;
  fatherPhone: string;
  motherName: string;
  motherPhone: string;
  address: string;
  currentSchool?: SchoolHistory | undefined;
  previousSchool?: SchoolHistory | undefined;
  /** Every previous school (old records keep only `previousSchool`). */
  previousSchools?: SchoolHistory[] | undefined;
  specialNeeds: boolean;
  medicalCondition: boolean;
  siblingInSchool: boolean;
  extra?: ApplicantExtra | undefined;
  status: ApplicantStatus;
  test?: TestResult | undefined;
}
export interface StudentRec extends Campus {
  id: string;
  firstName: string;
  lastName: string;
  session: string;
  className: string;
  section: string;
  house: string;
  hand: "Left Hand" | "Right Hand";
  dob: string;
  gender: string;
  nationality: string;
  religion: string;
  birthCert: string;
  fatherName: string;
  fatherPhone: string;
  motherName: string;
  motherPhone: string;
  address: string;
  status: "Active" | "Alumni";
  admittedOn: string;
  fromForm?: string | undefined;
  photo?: FileMeta | undefined;
  profile?: StudentProfile | undefined;
}
/** Old-ERP extra details carried from the application (optional so old records stay valid). */
export interface StudentProfile {
  placeOfBirth: string;
  passport: string;
  currentSchool?: SchoolHistory | undefined;
  previousSchools: SchoolHistory[];
  extra?: ApplicantExtra | undefined;
  specialNeeds: boolean;
  medicalCondition: boolean;
  siblingInSchool: boolean;
}
export interface House {
  id: string;
  name: string;
  approved: boolean;
}
export type ApprovalStatus = "Pending" | "Approved" | "Rejected";
export interface ExitRec {
  id: string;
  studentId: string;
  exitDate: string;
  reason: string;
  feedback: string;
  status: ApprovalStatus;
  /** Employee ID of who approved or rejected it. */
  decidedBy?: string | undefined;
}
export interface Incident {
  id: string;
  date: string;
  studentId: string;
  title: string;
  description: string;
  action: string;
  file?: FileMeta | undefined;
}
export interface TcRequest {
  id: string;
  studentId: string;
  reason: string;
  requestedOn: string;
  status: ApprovalStatus;
  certNo?: string | undefined;
  /** Date printed on the certificate. Certificates issued before this field existed have none. */
  issuedOn?: string | undefined;
  /** Employee ID of who approved or rejected it. */
  decidedBy?: string | undefined;
}
export interface CertSettings {
  title: string;
  body: string;
  sign1: string;
  sign2: string;
}

interface State extends WithArchive {
  soldForms: SoldForm[];
  applicants: Applicant[];
  students: StudentRec[];
  houses: House[];
  exits: ExitRec[];
  incidents: Incident[];
  tcRequests: TcRequest[];
  cert: CertSettings;
}

const seed = (): State => ({
  soldForms: [],
  applicants: [],
  students: [],
  houses: [
    { id: "HS-1", name: "Al-Fajr", approved: true },
    { id: "HS-2", name: "An-Nur", approved: true },
  ],
  exits: [],
  incidents: [],
  tcRequests: [],
  cert: {
    title: "Certificate of Achievement",
    body: "This is to certify that {name} of {class} has successfully completed {program}.",
    sign1: "Class Teacher",
    sign2: "Principal",
  },
});

const store = createBrowserStore<State>({ key: "rooh-student-store-v1", seed });
export const useStudents = store.use;
export const getStudents = store.get;

// ---------- Helpers ----------
export const fullName = (p: { firstName: string; lastName: string }) =>
  `${p.firstName} ${p.lastName}`.trim();

// ---------- Who may open a student record ----------
export type RecordAccess = "full" | "class" | "none";
/**
 * Full record for anyone with module.students. A teacher with students.view sees
 * only students of their own class (assignedClass, e.g. "Grade 4-A") and never the money tabs.
 */
export function studentRecordAccess(
  e: { role: string; assignedClass?: string | undefined },
  perms: readonly string[],
  rec: { className: string; section: string },
): RecordAccess {
  if (perms.includes("module.students")) return "full";
  const cls = e.assignedClass ?? "";
  const at = cls.lastIndexOf("-");
  const own = at > 0 && cls.slice(0, at) === rec.className && cls.slice(at + 1) === rec.section;
  if (e.role === "teacher" && perms.includes("students.view") && own) return "class";
  return "none";
}
/** Tabs that show money; hidden from class access. */
export const MONEY_TABS: readonly string[] = ["Fees", "Canteen"];
export function recordTabs<T extends string>(tabs: readonly T[], access: RecordAccess): T[] {
  return access === "class" ? tabs.filter((t) => !MONEY_TABS.includes(t)) : [...tabs];
}
export const ageOf = (dob: string) => {
  if (!dob) return "";
  const d = new Date(dob),
    n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
  return String(Math.max(0, a));
};
export const testTotal = (t?: TestResult) =>
  t
    ? {
        got: t.subjects.reduce((a, s) => a + s.obtained, 0),
        of: t.subjects.reduce((a, s) => a + s.total, 0),
      }
    : null;
/** Same child: same name, birth date and father's phone. */
const childKey = (s: StudentRec) =>
  [
    `${s.firstName} ${s.lastName}`.trim().toLowerCase(),
    s.dob,
    s.fatherPhone.replace(/\D/g, ""),
  ].join("|");
export const findStudentRec = (id: string) => store.get().students.find((s) => s.id === id);
export function nextStudentId(prefix = "RIS") {
  const y = today().slice(0, 4);
  const n =
    Math.max(
      0,
      ...store
        .get()
        .students.filter((s) => s.id.startsWith(`${prefix}-${y}-`))
        .map((s) => Number(s.id.split("-").pop()) || 0),
    ) + 1;
  return `${prefix}-${y}-${String(n).padStart(3, "0")}`;
}

// ---------- Desk actions: every change is saved on the server first; the cache follows the server's answer ----------
type DeskAnswer = { ok: true; id?: string } | { ok: false; message: string };
const unreachable = "The school server could not be reached. Nothing was saved.";
const answerError = (a: DeskAnswer) => (a.ok ? null : a.message);
const failed = (e: unknown) => ({
  ok: false as const,
  message: e instanceof Error ? e.message : unreachable,
});

interface DeskWire {
  exits: ExitRec[];
  tcRequests: TcRequest[];
  incidents: {
    id: string;
    studentId: string;
    incidentDate: string;
    title: string;
    description: string;
    action: string;
    file: string | null;
  }[];
  houses: { id: string; name: string; approved: boolean }[];
  soldForms: {
    formNo: string;
    branchId: string;
    soldDate: string;
    price: number;
    paymentMode: string;
    record: string;
  }[];
  cert: { title: string; body: string; sign1: string; sign2: string } | null;
}

// ---------- What has been read from the server in this page session ----------
/** "denied": the server answered that this login may not read the list. */
export type LoadState = "loading" | "ready" | "denied" | "failed";
export interface StudentSync {
  students: LoadState;
  desk: LoadState;
  applicants: LoadState;
  /** Student IDs the server returned or accepted. Anything else is only in this browser. */
  serverIds: ReadonlySet<string>;
}
let sync: StudentSync = {
  students: "loading",
  desk: "loading",
  applicants: "loading",
  serverIds: new Set(),
};
const syncListeners = new Set<() => void>();
const setSync = (next: Partial<StudentSync>) => {
  sync = { ...sync, ...next };
  syncListeners.forEach((l) => l());
};
export const getStudentSync = () => sync;
export const subscribeStudentSync = (listener: () => void) => {
  syncListeners.add(listener);
  return () => void syncListeners.delete(listener);
};

/** Loads the desk lists (exits, TCs, incidents, houses, sold forms, certificate wording) from the server. */
export async function refreshStudentDesk(): Promise<void> {
  const res = (await loadStudentDeskFn().catch(() => undefined)) as DeskWire | null | undefined;
  // The server answers null to a login that may not read the desk; no answer at all is a failure.
  if (!res) return setSync({ desk: res === null ? "denied" : "failed" });
  store.set((s) => ({
    ...s,
    exits: res.exits,
    tcRequests: res.tcRequests,
    incidents: res.incidents.map((i) => ({
      id: i.id,
      studentId: i.studentId,
      date: i.incidentDate,
      title: i.title,
      description: i.description,
      action: i.action,
      file: i.file ? (JSON.parse(i.file) as FileMeta) : undefined,
    })),
    houses: res.houses.map((h) => ({ id: h.id, name: h.name, approved: h.approved })),
    soldForms: res.soldForms.map((f) => ({
      ...(JSON.parse(f.record) as SoldForm),
      formNo: f.formNo,
      branchId: f.branchId,
      soldDate: f.soldDate,
      price: f.price,
      paymentMode: f.paymentMode,
    })),
    cert: res.cert ?? s.cert,
  }));
  setSync({ desk: "ready" });
}

export const students = {
  // Cache-only writes. No screen calls these: real saves go through saveStudentOnServer.
  // Kept for the test fixtures and the promotion move, which moves until the exam module goes to the server (B7).
  admit(rec: StudentRec) {
    if (store.get().students.some((x) => x.id === rec.id)) return "This student ID already exists";
    store.set((s) => ({
      ...s,
      students: [rec, ...s.students],
      applicants: rec.fromForm
        ? s.applicants.map((a) => (a.formNo === rec.fromForm ? { ...a, status: "Admitted" } : a))
        : s.applicants,
    }));
    return null;
  },
  /** Adds only new children. Returns the ones left out, so that the page can name them. */
  importStudents(recs: StudentRec[]): { added: number; duplicates: StudentRec[] } {
    const current = store.get().students;
    const ids = new Set(current.map((s) => s.id));
    const children = new Set(current.map(childKey));
    const fresh: StudentRec[] = [];
    const duplicates: StudentRec[] = [];
    for (const rec of recs) {
      if (ids.has(rec.id) || children.has(childKey(rec))) {
        duplicates.push(rec);
        continue;
      }
      ids.add(rec.id);
      children.add(childKey(rec));
      fresh.push(rec);
    }
    if (fresh.length) store.set((s) => ({ ...s, students: [...fresh, ...s.students] }));
    return { added: fresh.length, duplicates };
  },
  updateStudent(rec: StudentRec) {
    store.set((s) => ({ ...s, students: s.students.map((x) => (x.id === rec.id ? rec : x)) }));
  },
  async addSoldForm(f: SoldForm): Promise<string | null> {
    const { branchId, buildingId, ...rest } = f;
    const res = await addSoldFormFn({
      data: {
        formNo: f.formNo,
        branchId,
        soldDate: f.soldDate,
        price: f.price,
        paymentMode: f.paymentMode,
        record: { ...rest, branchId, buildingId },
      },
    }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
  async requestExit(e: Omit<ExitRec, "id" | "status" | "decidedBy">): Promise<string | null> {
    const res = await requestExitFn({
      data: {
        studentId: e.studentId,
        exitDate: e.exitDate,
        reason: e.reason,
        feedback: e.feedback,
      },
    }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
  /** Approving moves the student to Alumni on the server; both lists are reloaded from it. */
  async decideExit(id: string, status: "Approved" | "Rejected"): Promise<string | null> {
    const res = await decideExitFn({ data: { id, decision: status } }).catch(failed);
    if (res.ok) await Promise.all([refreshStudentDesk(), refreshStudents()]);
    return answerError(res);
  },
  async addIncident(i: Omit<Incident, "id">): Promise<string | null> {
    const res = await addIncidentFn({
      data: {
        studentId: i.studentId,
        incidentDate: i.date,
        title: i.title,
        description: i.description,
        action: i.action,
        file: i.file ? { name: i.file.name, size: i.file.size, type: i.file.type } : null,
      },
    }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
  async requestTc(t: { studentId: string; reason: string }): Promise<string | null> {
    const res = await requestTcFn({ data: t }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
  async decideTc(id: string, status: "Approved" | "Rejected"): Promise<string | null> {
    const res = await decideTcFn({ data: { id, decision: status } }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
  async addHouse(name: string): Promise<string | null> {
    const res = await addHouseFn({ data: { name } }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
  async approveHouse(id: string): Promise<string | null> {
    const res = await approveHouseFn({ data: { id } }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
  async removeHouse(id: string): Promise<string | null> {
    const res = await removeHouseFn({ data: { id } }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
  async saveCert(c: CertSettings): Promise<string | null> {
    const res = await saveCertSettingsFn({ data: c }).catch(failed);
    if (res.ok) await refreshStudentDesk();
    return answerError(res);
  },
};

export const statusTone = (s: ApplicantStatus | ApprovalStatus) =>
  (
    ({
      Pending: "neutral",
      Eligible: "success",
      "Not Eligible": "danger",
      Admitted: "info",
      Approved: "success",
      Rejected: "danger",
    }) as const
  )[s];

/**
 * Save an admitted or edited student on the server. The local cache changes only after the server says yes,
 * so a refused or failed save never shows as saved. Returns an error message, or null when saved.
 */
export async function saveStudentOnServer(
  rec: StudentRec,
  mode: "admit" | "update",
): Promise<string | null> {
  const res = await saveStudentFn({
    data: { mode, studentId: rec.id, record: JSON.stringify(rec) },
  }).catch(() => null);
  if (!res) return "Could not reach the server. Nothing was saved.";
  if (!res.ok) return res.message;
  setSync({ serverIds: new Set([...sync.serverIds, rec.id]) });
  store.set((s) => {
    const exists = s.students.some((x) => x.id === rec.id);
    return {
      ...s,
      students: exists ? s.students.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...s.students],
      applicants:
        mode === "admit" && rec.fromForm
          ? s.applicants.map((a) => (a.formNo === rec.fromForm ? { ...a, status: "Admitted" } : a))
          : s.applicants,
    };
  });
  return null;
}

/**
 * Refresh the cache from the server. A teacher's list has no profile or photo, so the browser keeps the
 * ones it already has for that student. Records that exist only in this browser are kept, not dropped.
 */
/** True when this child is already in the cache (same name and date of birth, the store's rule). */
export const isDuplicateChild = (rec: StudentRec) =>
  store.get().students.some((s) => childKey(s) === childKey(rec));

export async function refreshStudents(): Promise<void> {
  const res = await listStudentsFn().catch(() => null);
  if (!res) return setSync({ students: "failed" });
  if (!res.ok) return setSync({ students: "denied" });
  store.set((s) => {
    const local = new Map(s.students.map((x) => [x.id, x]));
    const fromServer = res.rows.map((row): StudentRec => {
      const server = JSON.parse(row.record) as StudentRec;
      const mine = local.get(row.studentId);
      return {
        ...server,
        photo: server.photo ?? mine?.photo,
        profile: server.profile ?? mine?.profile,
      };
    });
    const serverIds = new Set(res.rows.map((r) => r.studentId));
    const localOnly = s.students.filter((x) => !serverIds.has(x.id));
    return { ...s, students: [...fromServer, ...localOnly] };
  });
  setSync({ students: "ready", serverIds: new Set(res.rows.map((r) => r.studentId)) });
}

/** Saves an application on the server first, then mirrors it locally. "submit" creates; "update" changes it. */
export async function saveApplicantOnServer(
  a: Applicant,
  mode: "submit" | "update",
): Promise<string | null> {
  const res = await saveApplicantFn({ data: { mode, record: JSON.stringify(a) } }).catch(
    (e: unknown) => ({
      ok: false as const,
      message:
        e instanceof Error
          ? e.message
          : "The school server could not be reached. Nothing was saved.",
    }),
  );
  if (!res.ok) return res.message;
  store.set((s) => ({
    ...s,
    applicants:
      mode === "submit"
        ? [a, ...s.applicants.filter((x) => x.formNo !== a.formNo)]
        : s.applicants.map((x) => (x.formNo === a.formNo ? a : x)),
  }));
  return null;
}

/** Loads applications from the server. Rows the user may not read in full keep their local copy. */
export async function refreshApplicants(): Promise<void> {
  const res = await listApplicantsFn().catch(() => null);
  if (!res) return setSync({ applicants: "failed" });
  store.set((s) => {
    const fromServer: Applicant[] = [];
    const serverForms = new Set<string>();
    for (const row of res.rows) {
      if (!row.record) continue;
      serverForms.add(row.formNo);
      fromServer.push(JSON.parse(row.record) as Applicant);
    }
    const localOnly = s.applicants.filter((a) => !serverForms.has(a.formNo));
    return { ...s, applicants: [...fromServer, ...localOnly] };
  });
  setSync({ applicants: "ready" });
}

/**
 * Sends students and applications that exist only in this browser to the school server. Records the server
 * already holds are skipped, never overwritten. Each record still goes through the server's own checks
 * (permission, duplicate, size, audit). Applications first, so an admission can link to them.
 * Returns a report, or an error message when the server cannot be read.
 */
export async function uploadLegacyRecords(): Promise<LegacyUploadReport | string> {
  const [serverApps, serverStudents] = await Promise.all([
    listApplicantsFn().catch(() => null),
    listStudentsFn().catch(() => null),
  ]);
  if (!serverApps || !serverStudents) return "Could not reach the server. Nothing was sent.";
  if (!serverStudents.ok) return serverStudents.message;
  const local = store.get();
  const plan = planLegacyUpload(
    local.applicants,
    local.students,
    new Set(serverApps.rows.map((r) => r.formNo)),
    new Set(serverStudents.rows.map((r) => r.studentId)),
  );
  const report: LegacyUploadReport = {
    applicantsSent: 0,
    applicantsFailed: [],
    admittedSent: 0,
    applicantsOnServer: plan.applicantsOnServer,
    studentsSent: 0,
    studentsFailed: [],
    studentsOnServer: plan.studentsOnServer,
  };
  for (const a of plan.applicants) {
    const res = await saveApplicantFn({
      data: { mode: "submit", record: JSON.stringify(a) },
    }).catch(() => ({ ok: false as const, message: "server not reached" }));
    if (res.ok) report.applicantsSent++;
    else report.applicantsFailed.push(`${a.formNo}: ${res.message}`);
  }
  for (const st of plan.students) {
    const res = await saveStudentFn({
      data: { mode: "admit", studentId: st.id, record: JSON.stringify(st), legacyUpload: true },
    }).catch(() => ({ ok: false as const, message: "server not reached" }));
    if (res.ok) report.studentsSent++;
    else report.studentsFailed.push(`${st.id}: ${res.message}`);
  }
  // Admitted applications last: the server accepts that status only once the admitted student is on the server.
  for (const a of plan.admittedLater) {
    const res = await saveApplicantFn({
      data: { mode: "submit", record: JSON.stringify(a) },
    }).catch(() => ({ ok: false as const, message: "server not reached" }));
    if (res.ok) {
      report.applicantsSent++;
      report.admittedSent++;
    } else report.applicantsFailed.push(`${a.formNo}: ${res.message}`);
  }
  await Promise.all([refreshApplicants(), refreshStudents()]);
  return report;
}
