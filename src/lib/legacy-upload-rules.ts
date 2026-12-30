// Pure rules for sending records that exist only in this browser to the school server.
// The server stays the judge: it refuses duplicates, bad data and wrong permissions. These rules only decide
// what to try, so records the server already holds are not sent again, and nothing is overwritten.

export type LegacyApplicant = { formNo: string; status: string };
export type LegacyStudent = { id: string };

export type LegacyUploadPlan<A, S> = {
  /** Applications the server does not hold yet, sent first so an admission can link to them. */
  applicants: A[];
  /** Applications already marked Admitted here. The server refuses that status on a new save, so they are held. */
  heldAdmitted: string[];
  /** Applications the server already holds. */
  applicantsOnServer: number;
  /** Students the server does not hold yet. */
  students: S[];
  /** Students the server already holds. */
  studentsOnServer: number;
};

/** Decide what to send. Records the server already has are never sent again. */
export function planLegacyUpload<A extends LegacyApplicant, S extends LegacyStudent>(
  localApplicants: A[],
  localStudents: S[],
  serverFormNos: ReadonlySet<string>,
  serverStudentIds: ReadonlySet<string>,
): LegacyUploadPlan<A, S> {
  const plan: LegacyUploadPlan<A, S> = {
    applicants: [],
    heldAdmitted: [],
    applicantsOnServer: 0,
    students: [],
    studentsOnServer: 0,
  };
  for (const a of localApplicants) {
    if (serverFormNos.has(a.formNo)) plan.applicantsOnServer++;
    else if (a.status === "Admitted") plan.heldAdmitted.push(a.formNo);
    else plan.applicants.push(a);
  }
  for (const s of localStudents) {
    if (serverStudentIds.has(s.id)) plan.studentsOnServer++;
    else plan.students.push(s);
  }
  return plan;
}

export type LegacyUploadReport = {
  applicantsSent: number;
  applicantsFailed: string[];
  heldAdmitted: string[];
  applicantsOnServer: number;
  studentsSent: number;
  studentsFailed: string[];
  studentsOnServer: number;
};
