// Browser side of the portal student. Held in memory for the open page only.
import { portalFeeItems } from "./fee-store";
import type { GuardianPortal } from "./portal.server";
import type { Student } from "./portal-data";

/** The server's records with the fee lines worked out by the same maths as the staff fee pages. */
export const portalStudent = ({ student, money }: GuardianPortal): Student => ({
  ...student,
  fees: portalFeeItems(student.id, money),
});
