// Browser side of the exam snapshot. Every exam page loads it from the server before it renders (the
// routes use ssr: false, so the loader also runs in the browser on a full page load). A refused or
// unreachable server empties the copy: older or made-up data is never shown as the school's.
import { toast } from "sonner";
import { guardianExamSnapshotFn, staffExamSnapshotFn } from "./exam-snapshot.functions";
import type { ExamSnapshot } from "./exam-snapshot.server";
import { exams } from "./exam-store";

async function load(call: () => Promise<ExamSnapshot | null>): Promise<boolean> {
  try {
    const snap = await call();
    if (snap) {
      exams.hydrate(snap);
      return true;
    }
  } catch {
    toast.error("Could not load exam data from the school server", { id: "exams-load" });
  }
  exams.clear();
  return false;
}

export const refreshStaffExams = () => load(() => staffExamSnapshotFn());
export const refreshGuardianExams = () => load(() => guardianExamSnapshotFn());
