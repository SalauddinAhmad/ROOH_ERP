// Server functions that send the exam snapshot to the browser. The staff one passes requireStaff(), so a
// missing session is refused on the server. The guardian one reads the student from the verified
// portal cookie only; it never takes a Student ID from the browser.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { requireStaff } from "./require-staff";
import { guardianSafe } from "./guardian-fault";

export const staffExamSnapshotFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { staffExamSnapshot } = await import("./exam-snapshot.server");
    return staffExamSnapshot(context.staff);
  });

export const guardianExamSnapshotFn = createServerFn({ method: "GET" }).handler(async () =>
  guardianSafe("exam read", async () => {
    const { dbConfigured } = await import("./db/client.server");
    if (!dbConfigured()) return null;
    const { GUARDIAN_COOKIE } = await import("./guardian-session.server");
    const { unlockedGuardian } = await import("./portal.server");
    const g = await unlockedGuardian(getCookie(GUARDIAN_COOKIE));
    if (!g) return null;
    const { guardianExamSnapshot } = await import("./exam-snapshot.server");
    return guardianExamSnapshot(g.studentId);
  }),
);
