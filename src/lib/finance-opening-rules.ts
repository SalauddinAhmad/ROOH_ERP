// Pure rule for an account's opening balance. The opening is stored as one ledger row, so balances,
// reconciliation and month close read it like any other posting. It is set once per account, before the
// account has any activity, and only the Chairman (super admin) may set it.
import { LEDGER_ACCOUNTS } from "./finance-ledger-rules";
import { isDateLocked } from "./finance-controls-rules";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function openingProblem(input: {
  account: string;
  amount: number;
  asOf: string;
  isChairman: boolean;
  alreadySet: boolean;
  firstActivityDay: string | null;
  latestClosedMonth: string | null;
}): string | null {
  if (!input.isChairman) return "Only the Chairman may set an opening balance";
  if (!(LEDGER_ACCOUNTS as readonly string[]).includes(input.account))
    return "Choose a valid account";
  if (!Number.isFinite(input.amount) || input.amount <= 0)
    return "Enter an opening amount above zero";
  if (!DAY_RE.test(input.asOf)) return "Choose a valid date";
  if (input.alreadySet) return "Opening balance is already set for this account";
  if (input.firstActivityDay !== null && input.asOf >= input.firstActivityDay)
    return "The opening must be dated before the first entry on this account";
  if (isDateLocked(input.asOf, input.latestClosedMonth)) return "This accounting period is closed";
  return null;
}
