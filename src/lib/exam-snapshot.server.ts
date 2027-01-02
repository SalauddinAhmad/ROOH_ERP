// Server-only: the exam data the result pages need, read from PostgreSQL. The browser keeps a copy only
// so the existing result maths (termResult, gradeOf, canSit in exam-store.ts, CLAUDE.md §9) can run
// unchanged; every page refreshes that copy from this snapshot on load, and every write goes to the
// server first. Staff get the whole school (module.exams or module.students). A guardian gets only the
// signed-in student's rows and that student's class scale and timetable.
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  examClassPerf,
  examEligibility,
  examGradeBands,
  examMarks,
  examMonthlyReports,
  examPromotions,
  examPublications,
  examSchedules,
  examWeights,
  studentBehaviour,
  students,
  tempPasses,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import type {
  Behaviour,
  Eligibility,
  ExamSchedule,
  GradeBand,
  MonthlyReport,
  Promotion,
  TempPass,
  Weights,
} from "./exam-store";

/** The slices of the browser exam store that the server owns. Keys match exam-store.ts exactly. */
export interface ExamSnapshot {
  weights: Record<string, Record<string, Weights>>;
  grades: GradeBand[];
  classGrades: Record<string, GradeBand[]>;
  examMarks: Record<string, Record<string, number>>;
  classPerf: Record<string, Record<string, number>>;
  behaviour: Record<string, Record<string, Behaviour>>;
  published: Record<string, boolean>;
  monthly: MonthlyReport[];
  promotions: Promotion[];
  eligibility: Record<string, Eligibility>;
  passes: TempPass[];
  schedules: ExamSchedule[];
}

/** A new empty snapshot each call, so no two snapshots ever share an object. */
const emptySnapshot = (): ExamSnapshot => ({
  weights: {},
  grades: [],
  classGrades: {},
  examMarks: {},
  classPerf: {},
  behaviour: {},
  published: {},
  monthly: [],
  promotions: [],
  eligibility: {},
  passes: [],
  schedules: [],
});

const canRead = (actor: StaffIdentity) => {
  const perms = serverPermsOf(actor.role);
  return perms.includes("module.exams") || perms.includes("module.students");
};
const key = (...parts: string[]) => parts.join("|");
const day = (d: Date) => d.toISOString().slice(0, 10);
const num = (v: string | null) => (v === null ? null : Number(v));

/** Whole-school snapshot for staff who can see exams. Null when the actor has no access. */
export async function staffExamSnapshot(actor: StaffIdentity): Promise<ExamSnapshot | null> {
  if (!canRead(actor)) return null;
  return readSnapshot(null);
}

/** One student's snapshot for the guardian portal. An unknown student gets an empty snapshot. */
export async function guardianExamSnapshot(studentId: string): Promise<ExamSnapshot> {
  const { db } = getDb();
  const [st] = await db
    .select({ className: students.className, section: students.section })
    .from(students)
    .where(eq(students.studentId, studentId))
    .limit(1);
  if (!st?.className || !st.section) return emptySnapshot();
  return readSnapshot({ studentId, className: st.className, section: st.section });
}

type Scope = { studentId: string; className: string; section: string } | null;

/** "term|class|section" of every mark, class-performance and behaviour row in the snapshot. */
const resultKeys = (snap: ExamSnapshot) =>
  new Set(
    [
      ...Object.keys(snap.examMarks),
      ...Object.keys(snap.classPerf),
      ...Object.keys(snap.behaviour),
    ].map((k) => k.split("|").slice(0, 3).join("|")),
  );

/** Guardians never receive marks or ratings of a result the school has not published. */
function keepPublished(snap: ExamSnapshot) {
  for (const rows of [snap.examMarks, snap.classPerf, snap.behaviour])
    for (const k of Object.keys(rows))
      if (!snap.published[k.split("|").slice(0, 3).join("|")]) delete rows[k];
}

async function readSnapshot(scope: Scope): Promise<ExamSnapshot> {
  const { db } = getDb();
  const snap = emptySnapshot();
  const sid = scope?.studentId;

  // Mark weights: the whole school, or the student's class only.
  const weightRows = await db
    .select()
    .from(examWeights)
    .where(scope ? eq(examWeights.className, scope.className) : undefined);
  for (const w of weightRows) {
    (snap.weights[w.className] ??= {})[w.subject] = { exam: w.exam, ct: w.ct, cw: w.cw, hw: w.hw };
  }

  // Grade scales: the default scale, and each class's own scale.
  const bandRows = await db.select().from(examGradeBands).where(eq(examGradeBands.active, true));
  const bandOf = (r: (typeof bandRows)[number]): GradeBand => ({
    grade: r.grade,
    min: Number(r.minMark),
    max: Number(r.maxMark),
    point: Number(r.point),
    ...(r.remark ? { remark: r.remark } : {}),
  });
  const bySort = (a: GradeBand, b: GradeBand) => b.min - a.min;
  snap.grades = bandRows
    .filter((r) => r.scope === "")
    .map(bandOf)
    .sort(bySort);
  for (const r of bandRows) {
    if (r.scope === "" || (scope && r.scope !== scope.className)) continue;
    (snap.classGrades[r.scope] ??= []).push(bandOf(r));
  }
  for (const list of Object.values(snap.classGrades)) list.sort(bySort);

  // Term marks and behaviour are filed under the class and section saved with the record, so a
  // promotion does not move old results. The student's current class is used only for a row without one.
  const markRows = await db
    .select({
      term: examMarks.term,
      subject: examMarks.subject,
      studentId: examMarks.studentId,
      marks: examMarks.marks,
      className: sql<string | null>`coalesce(${examMarks.className}, ${students.className})`,
      section: sql<string | null>`coalesce(${examMarks.section}, ${students.section})`,
    })
    .from(examMarks)
    .innerJoin(students, eq(students.studentId, examMarks.studentId))
    .where(sid ? eq(examMarks.studentId, sid) : undefined);
  for (const r of markRows) {
    const mark = num(r.marks);
    if (mark === null || !r.className || !r.section) continue;
    (snap.examMarks[key(r.term, r.className, r.section, r.subject)] ??= {})[r.studentId] = mark;
  }

  const perfRows = await db
    .select()
    .from(examClassPerf)
    .where(sid ? eq(examClassPerf.studentId, sid) : undefined);
  for (const r of perfRows) {
    (snap.classPerf[key(r.term, r.className, r.section, r.subject)] ??= {})[r.studentId] = Number(
      r.marks,
    );
  }

  const behaviourRows = await db
    .select({
      term: studentBehaviour.term,
      studentId: studentBehaviour.studentId,
      punctuality: studentBehaviour.punctuality,
      behavior: studentBehaviour.behavior,
      cleanliness: studentBehaviour.cleanliness,
      handwriting: studentBehaviour.handwriting,
      comments: studentBehaviour.comments,
      className: sql<string | null>`coalesce(${studentBehaviour.className}, ${students.className})`,
      section: sql<string | null>`coalesce(${studentBehaviour.section}, ${students.section})`,
    })
    .from(studentBehaviour)
    .innerJoin(students, eq(students.studentId, studentBehaviour.studentId))
    .where(sid ? eq(studentBehaviour.studentId, sid) : undefined);
  for (const r of behaviourRows) {
    if (!r.className || !r.section) continue;
    (snap.behaviour[key(r.term, r.className, r.section)] ??= {})[r.studentId] = {
      punctuality: r.punctuality as Behaviour["punctuality"],
      behavior: r.behavior as Behaviour["behavior"],
      cleanliness: r.cleanliness as Behaviour["cleanliness"],
      handwriting: r.handwriting as Behaviour["handwriting"],
      comments: r.comments,
    };
  }

  const pubRows = await db.select().from(examPublications);
  for (const r of pubRows) {
    // A guardian gets the flags of the current class, and of classes the student has results in.
    const k = key(r.term, r.className, r.section);
    if (
      !scope ||
      (r.className === scope.className && r.section === scope.section) ||
      resultKeys(snap).has(k)
    )
      snap.published[k] = r.published;
  }
  if (scope) keepPublished(snap);

  const eligRows = await db
    .select()
    .from(examEligibility)
    .where(sid ? eq(examEligibility.studentId, sid) : undefined);
  for (const r of eligRows) {
    snap.eligibility[key(r.term, r.studentId)] = {
      status: r.status as Eligibility["status"],
      // Guardians get no staff Employee IDs.
      by: scope ? "" : (r.decidedBy ?? ""),
      date: day(r.updatedAt),
    };
  }

  const passRows = await db
    .select()
    .from(tempPasses)
    .where(sid ? eq(tempPasses.studentId, sid) : undefined);
  snap.passes = passRows.map((r) => ({
    id: r.id,
    term: r.term as TempPass["term"],
    studentId: r.studentId,
    exam: r.exam,
    start: r.startDate,
    end: r.endDate,
    status: r.status as TempPass["status"],
    ...(r.decidedBy && !scope ? { decidedBy: r.decidedBy } : {}),
  }));

  const monthlyRows = await db
    .select()
    .from(examMonthlyReports)
    .where(
      and(
        isNull(examMonthlyReports.archivedAt),
        scope
          ? and(
              eq(examMonthlyReports.className, scope.className),
              eq(examMonthlyReports.section, scope.section),
              eq(examMonthlyReports.published, true),
            )
          : undefined,
      ),
    );
  snap.monthly = monthlyRows.map((r) => ({
    id: r.id,
    term: r.term as MonthlyReport["term"],
    className: r.className,
    section: r.section,
    from: r.fromDate,
    to: r.toDate,
    published: r.published,
  }));

  const promoRows = await db
    .select()
    .from(examPromotions)
    .where(sid ? eq(examPromotions.studentId, sid) : undefined);
  snap.promotions = promoRows.map((r) => ({
    id: r.id,
    studentId: r.studentId,
    date: day(r.createdAt),
    type: r.promotionType as Promotion["type"],
    from: { session: r.fromSession, className: r.fromClass, section: r.fromSection },
    to: { session: r.toSession, className: r.toClass, section: r.toSection },
  }));

  const schedRows = await db
    .select()
    .from(examSchedules)
    .where(
      and(
        isNull(examSchedules.archivedAt),
        scope ? eq(examSchedules.className, scope.className) : undefined,
      ),
    );
  snap.schedules = schedRows.map((r) => ({
    id: r.id,
    examType: r.examType,
    className: r.className,
    title: r.title,
    addedOn: day(r.createdAt),
    // The file body is fetched one row at a time (getScheduleFile); only its name and type travel here.
    ...(r.fileName
      ? { file: { name: r.fileName, type: r.fileType ?? "", size: r.fileSize ?? 0 } }
      : {}),
  }));

  return snap;
}
