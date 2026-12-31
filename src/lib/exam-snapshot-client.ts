// Browser side of the exam snapshot. An exam page refreshes the browser copy once when it opens, so the
// result maths in exam-store.ts run on the school's current data. A refused or unreachable server leaves
// the existing copy alone and returns false; it never invents data.
import { useEffect } from "react";
import { guardianExamSnapshotFn, staffExamSnapshotFn } from "./exam-snapshot.functions";
import { exams } from "./exam-store";

export async function refreshStaffExams(): Promise<boolean> {
  try {
    const snap = await staffExamSnapshotFn();
    if (!snap) return false;
    exams.hydrate(snap);
    return true;
  } catch {
    return false;
  }
}

export async function refreshGuardianExams(): Promise<boolean> {
  try {
    const snap = await guardianExamSnapshotFn();
    if (!snap) return false;
    exams.hydrate(snap);
    return true;
  } catch {
    return false;
  }
}

/** Refreshes the exam copy once each time an exam page mounts. */
export function useExamRefresh(kind: "staff" | "guardian") {
  useEffect(() => {
    void (kind === "staff" ? refreshStaffExams() : refreshGuardianExams());
  }, [kind]);
}
