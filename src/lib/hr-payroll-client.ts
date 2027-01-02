// Browser side of HR and payroll. The school server is the only source: its answer is held in memory
// for this page session (payroll-store.ts), never in browser storage. Screens show it only after it
// has loaded. Every write goes to the server first, and the screen then reloads what it holds. The
// server alone decides who may do what and computes what a salary sheet says.
import { sessionKeyStore, writeOnce } from "./canteen-write";
import {
  addListItemFn,
  cancelLeaveFn,
  correctAttendanceFn,
  decideLeaveFn,
  decideResignFn,
  decideSalaryChangeFn,
  hrSnapshotFn,
  issueLetterFn,
  proposeSalaryChangeFn,
  recordCheckinFn,
  recordExitInterviewFn,
  removeListItemFn,
  requestLeaveFn,
  requestResignFn,
  savePayrollSettingsFn,
  saveProfileFn,
  saveSettlementFn,
  setClearanceFn,
  setMonthInputsFn,
  withdrawLetterFn,
} from "./hr-payroll.functions";
import { decidePayRunFn, submitPayRunFn } from "./payroll-run.functions";
import {
  clearPayroll,
  hydratePayroll,
  type AitSettings,
  type Department,
  type PayRow,
  type PayrollState,
  type ProfileEdit,
} from "./payroll-store";
import { createServerList } from "./server-list";
import type { WriteResult } from "./staff-write.server";

// Nothing is shown before the server has answered, not even what this browser once held.
clearPayroll();

const list = createServerList<PayrollState>(async () => {
  try {
    const snapshot = (await hrSnapshotFn()) as PayrollState | null;
    if (snapshot) hydratePayroll(snapshot);
    else clearPayroll();
    return snapshot;
  } catch (error) {
    clearPayroll();
    throw error;
  }
});
/** `data` is null until the server answers, and `failed` when it cannot. */
export const useHrData = list.use;
export const refreshHr = list.refresh;
const keys = sessionKeyStore();

/** Null when the server saved it; otherwise the sentence to show. Reloads whatever the answer was. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<WriteResult>,
): Promise<string | null> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await list.refresh();
  return out.kind === "saved" ? null : out.message;
}

type ListKind = "titles" | "designations" | "departments";

export const payrollServer = {
  saveProfile(employeeId: string, edit: ProfileEdit) {
    const input = { employeeId, edit };
    return send({ profile: input }, (idempotencyKey) =>
      saveProfileFn({ data: { ...input, idempotencyKey } }),
    );
  },
  saveSettings(ait: AitSettings, otRate: number, lateRule: number) {
    const input = { ait, otRate, lateRule };
    return send({ rules: input }, (idempotencyKey) =>
      savePayrollSettingsFn({ data: { ...input, idempotencyKey } }),
    );
  },
  setMonthInputs(input: {
    employeeId: string;
    month: string;
    overtimeHours?: number;
    festival?: number;
    adjustment?: { add: number; deduct: number; note: string };
  }) {
    return send({ inputs: input }, (idempotencyKey) =>
      setMonthInputsFn({ data: { ...input, idempotencyKey } }),
    );
  },
  proposeSalary(employeeId: string, increment: number, month: string) {
    const input = { employeeId, increment, month };
    return send({ salary: input }, (idempotencyKey) =>
      proposeSalaryChangeFn({ data: { ...input, idempotencyKey } }),
    );
  },
  decideSalary(id: string, decision: "Approve" | "Reject") {
    const input = { id, decision };
    return send({ salaryDecision: input }, (idempotencyKey) =>
      decideSalaryChangeFn({ data: { ...input, idempotencyKey } }),
    );
  },
  /** HR sends the sheet it is looking at; the server refuses when its own figures differ. */
  submitRun(month: string, rows: PayRow[]) {
    const input = { month, seen: rows.map((r) => ({ empId: r.empId, net: r.net })) };
    return send({ run: input }, (idempotencyKey) =>
      submitPayRunFn({ data: { ...input, idempotencyKey } }),
    );
  },
  decideRun(month: string, decision: "Approve" | "Return", reason: string) {
    const input = { month, decision, reason };
    return send({ runDecision: input }, (idempotencyKey) =>
      decidePayRunFn({ data: { ...input, idempotencyKey } }),
    );
  },
  requestLeave(input: {
    type: "Annual" | "Special" | "Short" | "Early";
    from: string;
    to: string;
    reason: string;
    contact: string;
  }) {
    return send({ leave: input }, (idempotencyKey) =>
      requestLeaveFn({ data: { ...input, idempotencyKey } }),
    );
  },
  cancelLeave(id: string) {
    return send({ cancelLeave: id }, (idempotencyKey) =>
      cancelLeaveFn({ data: { id, idempotencyKey } }),
    );
  },
  decideLeave(id: string, decision: "Approve" | "Reject") {
    const input = { id, decision };
    return send({ leaveDecision: input }, (idempotencyKey) =>
      decideLeaveFn({ data: { ...input, idempotencyKey } }),
    );
  },
  checkin(action: "in" | "out", day: string) {
    return send({ checkin: { action, day } }, (idempotencyKey) =>
      recordCheckinFn({ data: { action, idempotencyKey } }),
    );
  },
  correctAttendance(input: { employeeId: string; day: string; inTime: string; outTime: string }) {
    return send({ attendance: input }, (idempotencyKey) =>
      correctAttendanceFn({ data: { ...input, idempotencyKey } }),
    );
  },
  requestResign(input: {
    employeeId: string;
    lastDay: string;
    reason: string;
    approverId: string;
  }) {
    return send({ resign: input }, (idempotencyKey) =>
      requestResignFn({ data: { ...input, idempotencyKey } }),
    );
  },
  decideResign(id: string, decision: "Approve" | "Reject") {
    const input = { id, decision };
    return send({ resignDecision: input }, (idempotencyKey) =>
      decideResignFn({ data: { ...input, idempotencyKey } }),
    );
  },
  setClearance(id: string, dept: string, ok: boolean) {
    const input = { id, dept, ok };
    return send({ clearance: input }, (idempotencyKey) =>
      setClearanceFn({ data: { ...input, idempotencyKey } }),
    );
  },
  settle(id: string, payable: number, deduction: number, note: string) {
    const input = { id, payable, deduction, note };
    return send({ settle: input }, (idempotencyKey) =>
      saveSettlementFn({ data: { ...input, idempotencyKey } }),
    );
  },
  issueLetter(input: {
    employeeId: string;
    kind: string;
    day: string;
    startDay: string | null;
    body: string;
  }) {
    return send({ letter: input }, (idempotencyKey) =>
      issueLetterFn({ data: { ...input, idempotencyKey } }),
    );
  },
  withdrawLetter(id: string) {
    return send({ withdraw: id }, (idempotencyKey) =>
      withdrawLetterFn({ data: { id, idempotencyKey } }),
    );
  },
  addInterview(input: {
    employeeId: string;
    day: string;
    reasons: string[];
    strongest: string;
    improve: string;
    supervisor: string;
    rating: number;
  }) {
    return send({ interview: input }, (idempotencyKey) =>
      recordExitInterviewFn({ data: { ...input, idempotencyKey } }),
    );
  },
  addListItem(kind: ListKind, name: string, type?: Department["type"]) {
    const input = { kind, name, ...(type ? { type } : {}) };
    return send({ listAdd: input }, (idempotencyKey) =>
      addListItemFn({ data: { ...input, idempotencyKey } }),
    );
  },
  removeListItem(kind: ListKind, name: string) {
    const input = { kind, name };
    return send({ listRemove: input }, (idempotencyKey) =>
      removeListItemFn({ data: { ...input, idempotencyKey } }),
    );
  },
};
