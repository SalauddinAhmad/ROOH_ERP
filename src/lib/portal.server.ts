// Server-only: what the guardian portal shows of its own student. The caller must already have
// verified the guardian session; the Student ID comes from that session, never from the request.
// Only the fields the portal shows leave the server: no staff IDs, notes or other students.
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  feeCharges,
  feeConcessions,
  feeReceiptLines,
  feeReceipts,
  feeSettings,
  students,
} from "./db/schema";
import { guardianAcademics } from "./academic-setup.server";
import { SETTINGS_KEY } from "./fee-config.server";
import { DEFAULT_FEE_SETTINGS, type FeeFacts } from "./fee-store";
import type { StudentRec } from "./student-store";
import type { Student } from "./portal-data";

export interface GuardianPortal {
  /** Everything on the portal student except the fee lines, which are worked out from `money`. */
  student: Omit<Student, "fees">;
  money: FeeFacts;
}

/** The student's forwarded fees, collections and discounts, as the staff fee pages hold them. */
async function feeFacts(studentId: string): Promise<FeeFacts> {
  const { db } = getDb();
  const charges = await db
    .select()
    .from(feeCharges)
    .where(and(eq(feeCharges.studentId, studentId), eq(feeCharges.status, "Active")))
    .orderBy(asc(feeCharges.createdAt), asc(feeCharges.id));
  const receipts = await db
    .select()
    .from(feeReceipts)
    .where(and(eq(feeReceipts.studentId, studentId), ne(feeReceipts.status, "Rejected")));
  const lines = receipts.length
    ? await db
        .select()
        .from(feeReceiptLines)
        .where(
          inArray(
            feeReceiptLines.paymentId,
            receipts.map((r) => r.id),
          ),
        )
    : [];
  const concessions = await db
    .select()
    .from(feeConcessions)
    .where(and(eq(feeConcessions.studentId, studentId), eq(feeConcessions.archived, false)));
  return {
    invoices: charges.map((c) => ({
      id: c.id,
      studentId: c.studentId,
      month: c.month,
      typeName: c.typeName,
      description: c.description,
      amount: Number(c.amount),
      dueDate: String(c.dueDate),
      kind: c.kind as FeeFacts["invoices"][number]["kind"],
      createdOn: String(c.createdOn),
    })),
    payments: receipts.map((r) => {
      const own = lines
        .filter((l) => l.paymentId === r.id)
        .map((l) => ({ invoiceId: l.invoiceId, amount: Number(l.amount) }));
      return {
        id: r.id,
        receiptNo: r.receiptNo,
        studentId: r.studentId,
        date: String(r.day),
        mode: r.mode,
        reference: "",
        lines: own,
        total: Number(r.total),
        collectedBy: "",
        status: r.status as FeeFacts["payments"][number]["status"],
        note: "",
      };
    }),
    discounts: concessions.map((d) => ({
      id: d.id,
      studentId: d.studentId,
      typeName: d.discountType,
      applicableFor: d.applicableFor,
      mode: d.mode === "%" ? ("%" as const) : ("Fixed" as const),
      value: Number(d.value),
      status: d.status as FeeFacts["discounts"][number]["status"],
      createdOn: String(d.createdOn),
      decidedOn: d.decidedOn ? String(d.decidedOn) : undefined,
    })),
  };
}

/** The signed-in student's profile, class teacher, attendance and fees. Null for an unknown ID. */
export async function guardianPortal(studentId: string): Promise<GuardianPortal | null> {
  const { db } = getDb();
  const [row] = await db.select().from(students).where(eq(students.studentId, studentId)).limit(1);
  if (!row) return null;
  // The full admission record. A student added without one shows blanks, never invented details.
  const r = row.profile as Partial<StudentRec>;
  const x = r.profile?.extra;
  const className = row.className ?? "";
  const section = row.section ?? "";
  const mates =
    className && section
      ? await db
          .select({ id: students.studentId })
          .from(students)
          .where(
            and(
              eq(students.status, "Active"),
              eq(students.className, className),
              eq(students.section, section),
            ),
          )
      : [];
  const school = await guardianAcademics(studentId);
  const days = school.attendance;
  const [settings] = await db
    .select({ graceDays: feeSettings.graceDays })
    .from(feeSettings)
    .where(eq(feeSettings.id, SETTINGS_KEY));
  return {
    student: {
      id: row.studentId,
      name: row.name,
      className,
      section,
      roll:
        mates
          .map((m) => m.id)
          .sort((a, b) => a.localeCompare(b))
          .indexOf(row.studentId) + 1,
      session: r.session ?? "",
      campus: "",
      house: r.house ?? "",
      dob: r.dob ?? "",
      gender: r.gender ?? "",
      bloodGroup: x?.bloodGroup ?? "",
      father: r.fatherName ?? "",
      fatherPhone: r.fatherPhone ?? "",
      mother: r.motherName ?? "",
      motherPhone: r.motherPhone ?? "",
      address: r.address ?? "",
      classTeacher: school.classTeacher,
      attendance: {
        present: days.filter((d) => d.mark === "P").length,
        absent: days.filter((d) => d.mark === "A").length,
        late: days.filter((d) => d.mark === "L").length,
      },
      attendanceDays: days,
      photo: r.photo,
      placeOfBirth: r.profile?.placeOfBirth ?? "",
      nationality: r.nationality ?? "",
      religion: r.religion ?? "",
      guardianName: x?.guardianName ?? "",
      guardianPhone: x?.guardianPhone ?? "",
      admittedOn: r.admittedOn ?? "",
      graceDays: settings?.graceDays ?? DEFAULT_FEE_SETTINGS.graceDays,
    },
    money: await feeFacts(studentId),
  };
}
