// Portal student type, the fee summary and money/date formats of the guardian portal.
// All other school data lives in the module stores (`*-store.ts`).

import { today } from "./dates";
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
  attendanceDays?: { date: string; mark: "P" | "A" | "L" }[] | undefined;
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

export function feeSummary(s: Student | Pick<Student, "fees" | "graceDays">) {
  const now = new Date(today());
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
