// Pure salary maths for the server (Batch 1). No database, no browser state: every input is passed in.
// It mirrors payroll-store.ts (aitOf, payslipOf totals) so the server can check a sheet or compute a
// payslip the same way. The browser store keeps its own copy until the screens are switched over;
// payroll-maths.test.ts runs both on the same numbers and fails if they ever differ.
import { roundTaka } from "./amount";

export interface AitSettings {
  exemptPct: number;
  maleThreshold: number;
  femaleThreshold: number;
  ratePct: number;
}

/** The default tax settings of the school (the same as payroll-store.ts). */
export const DEFAULT_AIT: AitSettings = {
  exemptPct: 33,
  maleThreshold: 350000,
  femaleThreshold: 400000,
  ratePct: 5,
};

/** Monthly income tax: yearly taxable (after exemption % and gender threshold) × rate, ÷ 12. */
export function aitOfPure(gross: number, gender: string, ait: AitSettings = DEFAULT_AIT): number {
  const yearly = gross * 12 * (1 - ait.exemptPct / 100);
  const taxable = Math.max(
    0,
    yearly - (gender === "Female" ? ait.femaleThreshold : ait.maleThreshold),
  );
  return Math.round((taxable * ait.ratePct) / 100 / 12);
}

export interface UnpaidDays {
  unauthorised: number;
  lateDays: number;
  halfDay: number;
  preJoinDays: number;
  postExitDays: number;
}

/** A day is gross ÷ 30; a half day is half of that. */
export function dayDeductionsPure(gross: number, days: UnpaidDays) {
  const perDay = Math.round(gross / 30);
  return {
    perDay,
    absentDeduction: days.unauthorised * perDay,
    lateDeduction: days.lateDays * perDay,
    halfDayDeduction: Math.round((days.halfDay * perDay) / 2),
    joinDeduction: days.preJoinDays * perDay,
    exitDeduction: days.postExitDays * perDay,
  };
}

export interface PayslipInput {
  gross: number;
  allowance: number;
  lunch: number;
  loan: number;
  /** The profile's other deduction. */
  otherDeduction: number;
  gender: string;
  /** Hours × rate is the overtime pay. */
  overtimeHours: number;
  otRate: number;
  festival: number;
  adjustmentAdd: number;
  adjustmentDeduct: number;
  /** Arrears paid this month and the tax on them. */
  arrears: number;
  arrearsAit: number;
  days: UnpaidDays;
  ait?: AitSettings;
}

export interface PayslipTotals {
  overtime: number;
  perDay: number;
  absentDeduction: number;
  lateDeduction: number;
  halfDayDeduction: number;
  joinDeduction: number;
  exitDeduction: number;
  ait: number;
  totalEarning: number;
  totalDeduction: number;
  net: number;
}

/** The money side of a payslip: earnings, deductions, tax and net, with the store's rounding. */
export function payslipTotals(p: PayslipInput): PayslipTotals {
  const overtime = Math.round(p.overtimeHours * p.otRate);
  const totalEarning = roundTaka(
    p.gross + p.allowance + overtime + p.festival + p.adjustmentAdd + p.arrears,
  );
  const d = dayDeductionsPure(p.gross, p.days);
  const ait = aitOfPure(p.gross, p.gender, p.ait);
  const totalDeduction = roundTaka(
    d.absentDeduction +
      d.lateDeduction +
      d.halfDayDeduction +
      d.joinDeduction +
      d.exitDeduction +
      p.lunch +
      p.otherDeduction +
      p.adjustmentDeduct +
      p.loan +
      ait +
      p.arrearsAit,
  );
  return {
    overtime,
    perDay: d.perDay,
    absentDeduction: d.absentDeduction,
    lateDeduction: d.lateDeduction,
    halfDayDeduction: d.halfDayDeduction,
    joinDeduction: d.joinDeduction,
    exitDeduction: d.exitDeduction,
    ait,
    totalEarning,
    totalDeduction,
    net: Math.max(0, roundTaka(totalEarning - totalDeduction)),
  };
}
