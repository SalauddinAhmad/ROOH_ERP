// Pure rules for sending records that exist only in this browser to the school server.
// The server stays the judge: it refuses duplicates, bad data and wrong permissions. These rules only decide
// what to try, so records the server already holds are not sent again, and nothing is overwritten.

export type LegacyApplicant = { formNo: string; status: string };
export type LegacyStudent = { id: string };

export type LegacyUploadPlan<A, S> = {
  /** Pending, Eligible or Not Eligible applications the server does not hold yet. Sent first. */
  applicants: A[];
  /**
   * Applications marked Admitted here that the server does not hold yet. The server accepts Admitted only when
   * the student is already on the server, so these are sent after the students.
   */
  admittedLater: A[];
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
    admittedLater: [],
    applicantsOnServer: 0,
    students: [],
    studentsOnServer: 0,
  };
  for (const a of localApplicants) {
    if (serverFormNos.has(a.formNo)) plan.applicantsOnServer++;
    else if (a.status === "Admitted") plan.admittedLater.push(a);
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
  admittedSent: number;
  applicantsOnServer: number;
  studentsSent: number;
  studentsFailed: string[];
  studentsOnServer: number;
};
