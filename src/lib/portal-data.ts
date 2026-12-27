// Demo data layer. Replace these functions with calls to the school's own API
// when the backend is ready — every screen reads data only through this file.

export type FeeStatus = "paid" | "due" | "upcoming";
export interface FeeItem {
  id: string;
  month: string;
  type: string;
  amount: number;
  dueDate: string; // ISO
  status: FeeStatus;
  paidOn?: string | undefined;
  receiptNo?: string | undefined;
  pendingAmount?: number;
  approvedAmount?: number;
}
export interface Student {
  id: string;
  name: string;
  className: string;
  section: string;
  roll: number;
  session: string;
  campus: string;
  house: string;
  dob: string;
  gender: string;
  bloodGroup: string;
  father: string;
  fatherPhone: string;
  mother: string;
  motherPhone: string;
  address: string;
  classTeacher: string;
  attendance: { present: number; absent: number; late: number };
  fees: FeeItem[];
  /** Admission photo (staff Student record). */
  photo?:
    | {
        name: string;
        size: number;
        type: string;
        url?: string | undefined;
        dataUrl?: string | undefined;
      }
    | undefined;
  /** Day-by-day attendance marked by teachers, newest first. */
  attendanceDays?: { date: string; mark: "P" | "A" | "L" }[];
  placeOfBirth?: string;
  nationality?: string;
  religion?: string;
  guardianName?: string;
  guardianPhone?: string;
  admittedOn?: string;
  /** Admin-set lock grace days (from Fees settings). */
  graceDays?: number;
}

/** Admin setting: days after due date before the account is locked. */
export const SCHOOL_SETTINGS = {
  name: "ROOH International School",
  campusLabel: "Campus-1",
  feeLockGraceDays: 5,
  officeHours: "Sun–Thu, 8:00 AM – 2:30 PM",
  accountsPhone: "+880 1XXX-XXXXXX",
};

const today = new Date();
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (n: number) => {
  const d = new Date(today);
  d.setDate(d.getDate() + n);
  return iso(d);
};

export const STUDENTS: Student[] = [
  {
    id: "RIS-2026-001",
    name: "Ayaan Rahman",
    className: "Grade 4",
    section: "A",
    roll: 7,
    session: "2026-2027",
    campus: "Campus-1",
    house: "Al-Fajr",
    dob: "2016-03-14",
    gender: "Male",
    bloodGroup: "B+",
    father: "Mahmudur Rahman",
    fatherPhone: "+880 1711-000001",
    mother: "Nusrat Jahan",
    motherPhone: "+880 1811-000002",
    address: "House 12, Road 5, Dhanmondi, Dhaka",
    classTeacher: "Ms. Farzana Akter",
    attendance: { present: 98, absent: 4, late: 3 },
    fees: [
      {
        id: "f1",
        month: "July 2026",
        type: "Tuition Fee",
        amount: 6500,
        dueDate: "2026-07-10",
        status: "paid",
        paidOn: "2026-07-05",
        receiptNo: "RC-24011",
      },
      {
        id: "f2",
        month: "August 2026",
        type: "Tuition Fee",
        amount: 6500,
        dueDate: "2026-08-10",
        status: "paid",
        paidOn: "2026-08-08",
        receiptNo: "RC-24388",
      },
      {
        id: "f3",
        month: "September 2026",
        type: "Tuition Fee",
        amount: 6500,
        dueDate: "2026-09-10",
        status: "paid",
        paidOn: "2026-09-09",
        receiptNo: "RC-24702",
      },
      {
        id: "f4",
        month: "October 2026",
        type: "Tuition Fee",
        amount: 6500,
        dueDate: addDays(5),
        status: "due",
      },
      {
        id: "f5",
        month: "October 2026",
        type: "Transport Fee",
        amount: 1500,
        dueDate: addDays(5),
        status: "due",
      },
      {
        id: "f6",
        month: "November 2026",
        type: "Tuition Fee",
        amount: 6500,
        dueDate: "2026-11-10",
        status: "upcoming",
      },
    ],
  },
  {
    id: "RIS-2026-002",
    name: "Maryam Hossain",
    className: "Grade 2",
    section: "B",
    roll: 3,
    session: "2026-2027",
    campus: "Campus-1",
    house: "An-Nur",
    dob: "2018-09-02",
    gender: "Female",
    bloodGroup: "O+",
    father: "Tanvir Hossain",
    fatherPhone: "+880 1711-000003",
    mother: "Sabina Yasmin",
    motherPhone: "+880 1811-000004",
    address: "Flat 4B, Road 11, Banani, Dhaka",
    classTeacher: "Mr. Abdullah Al Bahar",
    attendance: { present: 91, absent: 9, late: 6 },
    fees: [
      {
        id: "g1",
        month: "August 2026",
        type: "Tuition Fee",
        amount: 5800,
        dueDate: "2026-08-10",
        status: "paid",
        paidOn: "2026-08-10",
        receiptNo: "RC-24390",
      },
      {
        id: "g2",
        month: "September 2026",
        type: "Tuition Fee",
        amount: 5800,
        dueDate: addDays(-20),
        status: "due",
      },
      {
        id: "g3",
        month: "October 2026",
        type: "Tuition Fee",
        amount: 5800,
        dueDate: addDays(5),
        status: "due",
      },
    ],
  },
];

export const ROUTINE = [
  { time: "08:00", end: "08:45", subject: "English", teacher: "Ms. Farzana Akter", room: "201" },
  { time: "08:45", end: "09:30", subject: "Mathematics", teacher: "Mr. Rakib Hasan", room: "201" },
  { time: "09:45", end: "10:30", subject: "Science", teacher: "Ms. Tahmina Islam", room: "Lab 1" },
  { time: "10:30", end: "11:15", subject: "Quran & Arabic", teacher: "Ustadh Ajmin", room: "103" },
  { time: "11:30", end: "12:15", subject: "Bangla", teacher: "Ms. Shirin Sultana", room: "201" },
  { time: "12:15", end: "13:00", subject: "Islamic Studies", teacher: "Ustadh Kamal", room: "201" },
];

export const HOMEWORK = [
  {
    subject: "Mathematics",
    title: "Fractions — Exercise 4.2 (Q1–10)",
    due: "Tomorrow",
    done: false,
  },
  { subject: "English", title: "Write a paragraph: My Favourite Season", due: "Thu", done: false },
  { subject: "Science", title: "Label the parts of a plant", due: "Today", done: true },
];

export const RESULTS = [
  { subject: "English", mid: 86, final: 91 },
  { subject: "Mathematics", mid: 92, final: 95 },
  { subject: "Science", mid: 81, final: 88 },
  { subject: "Bangla", mid: 78, final: 84 },
  { subject: "Quran & Arabic", mid: 94, final: 96 },
  { subject: "Islamic Studies", mid: 89, final: 90 },
];

export const NOTICES = [
  { date: "2026-10-12", title: "Mid Term Assessment begins", tag: "Exam" },
  { date: "2026-10-18", title: "STEM Exhibition — parents welcome", tag: "Event" },
  { date: "2026-10-24", title: "Parent–Teacher Meeting", tag: "Meeting" },
];

export function feeSummary(s: Student) {
  const now = new Date(iso(new Date()));
  const due = s.fees.filter((f) => f.status === "due");
  const total = due.reduce((a, f) => a + f.amount, 0);
  const overdue = due.filter((f) => new Date(f.dueDate) < now);
  const lockLimit = (f: FeeItem) => {
    const d = new Date(f.dueDate);
    d.setDate(d.getDate() + (s.graceDays ?? SCHOOL_SETTINGS.feeLockGraceDays));
    return d;
  };
  const locked = due.some((f) => lockLimit(f) < now);
  const nextDue = [...due].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const paidTotal = s.fees.reduce(
    (a, f) => a + (f.approvedAmount ?? (f.status === "paid" ? f.amount : 0)),
    0,
  );
  return { due, total, overdue, locked, nextDue, paidTotal };
}

export const taka = (n: number) => "৳" + n.toLocaleString("en-IN");
export const fmtDate = (d: string) =>
  !d
    ? "—"
    : new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
