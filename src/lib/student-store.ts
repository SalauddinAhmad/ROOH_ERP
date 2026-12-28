// Admissions & Students store kept in this browser (localStorage). Starts with no records.
// Replace with the school's own API; the server must re-validate everything and enforce `module.students`.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { today } from "./dates";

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
const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
/** Same child: same name, birth date and father's phone. */
const childKey = (s: StudentRec) =>
  [
    `${s.firstName} ${s.lastName}`.trim().toLowerCase(),
    s.dob,
    s.fatherPhone.replace(/\D/g, ""),
  ].join("|");
export const studentsInBranch = (branchId: string) =>
  store.get().students.filter((s) => s.branchId === branchId).length;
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

// ---------- Mutations (return an error message or null) ----------
export const students = {
  addSoldForm(f: SoldForm) {
    if (store.get().soldForms.some((x) => x.formNo.toLowerCase() === f.formNo.toLowerCase()))
      return "This form number is already used";
    store.set((s) => ({ ...s, soldForms: [f, ...s.soldForms] }));
    return null;
  },
  submitApplication(a: Omit<Applicant, "status">) {
    if (store.get().applicants.some((x) => x.formNo === a.formNo))
      return "An application for this form number already exists";
    store.set((s) => ({ ...s, applicants: [{ ...a, status: "Pending" }, ...s.applicants] }));
    return null;
  },
  saveTest(formNo: string, test: TestResult, eligible: boolean) {
    store.set((s) => ({
      ...s,
      applicants: s.applicants.map((a) =>
        a.formNo === formNo && a.status !== "Admitted"
          ? { ...a, test, status: eligible ? "Eligible" : "Not Eligible" }
          : a,
      ),
    }));
  },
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
  addHouse(name: string) {
    if (store.get().houses.some((h) => h.name.toLowerCase() === name.toLowerCase()))
      return "This house already exists";
    store.set((s) => ({ ...s, houses: [...s.houses, { id: uid("HS-"), name, approved: false }] }));
    return null;
  },
  approveHouse(id: string) {
    store.set((s) => ({
      ...s,
      houses: s.houses.map((h) => (h.id === id ? { ...h, approved: true } : h)),
    }));
  },
  removeHouse(id: string) {
    store.set((s) => archiveRow(s, "houses", id));
  },
  requestExit(e: Omit<ExitRec, "id" | "status">) {
    if (store.get().exits.some((x) => x.studentId === e.studentId && x.status === "Pending"))
      return "An exit request is already pending for this student";
    store.set((s) => ({ ...s, exits: [{ ...e, id: uid("EX-"), status: "Pending" }, ...s.exits] }));
    return null;
  },
  decideExit(id: string, status: "Approved" | "Rejected", byId: string): string | null {
    const ex = store.get().exits.find((x) => x.id === id);
    if (!ex) return "Exit request not found";
    if (ex.status !== "Pending") return "This request is already decided";
    store.set((s) => ({
      ...s,
      exits: s.exits.map((x) => (x.id === id ? { ...x, status, decidedBy: byId } : x)),
      students:
        status === "Approved"
          ? s.students.map((st) => (st.id === ex.studentId ? { ...st, status: "Alumni" } : st))
          : s.students,
    }));
    return null;
  },
  addIncident(i: Omit<Incident, "id">) {
    store.set((s) => ({ ...s, incidents: [{ ...i, id: uid("IN-") }, ...s.incidents] }));
  },
  requestTc(t: Omit<TcRequest, "id" | "status" | "requestedOn">) {
    if (store.get().tcRequests.some((x) => x.studentId === t.studentId && x.status === "Pending"))
      return "A TC request is already pending for this student";
    store.set((s) => ({
      ...s,
      tcRequests: [
        { ...t, id: uid("TC-"), status: "Pending", requestedOn: today() },
        ...s.tcRequests,
      ],
    }));
    return null;
  },
  decideTc(id: string, status: "Approved" | "Rejected", byId: string): string | null {
    const requests = store.get().tcRequests;
    const request = requests.find((x) => x.id === id);
    if (!request) return "TC request not found";
    if (request.status !== "Pending") return "This request is already decided";
    const serial = String(requests.filter((t) => t.certNo).length + 1).padStart(3, "0");
    const issued =
      status === "Approved"
        ? { certNo: `TC-${today().slice(0, 4)}-${serial}`, issuedOn: today() }
        : {};
    store.set((s) => ({
      ...s,
      tcRequests: s.tcRequests.map((x) =>
        x.id === id ? { ...x, status, decidedBy: byId, ...issued } : x,
      ),
    }));
    return null;
  },
  saveCert(c: CertSettings) {
    store.set((s) => ({ ...s, cert: c }));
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
