// Shape of the finance state the server sends the browser (petty cash, bills, karz, budgets and opening
// balances). Browser-safe: types only, so both the server and the finance store can import it.

export type WireAccount = "Cash" | "Bank" | "Other";
export type WireApproval = "Pending" | "Approved" | "Rejected";

export interface WirePettyLine {
  date: string;
  description: string;
  amount: number;
}
export interface WirePetty {
  id: string;
  empId: string;
  date: string;
  assigned: number;
  lines: WirePettyLine[];
  settled: boolean;
  settledOn?: string | undefined;
  byId: string;
}
export interface WireBill {
  id: string;
  poNo: string;
  supplier: string;
  contact: string;
  billNo: string;
  date: string;
  amount: number;
  notes?: string | undefined;
  head?: string | undefined;
  summary?: string | undefined;
  file?: { name: string; size: number; type: string } | undefined;
  status: "Unpaid" | "Paid";
  paidFrom?: WireAccount | undefined;
  paidOn?: string | undefined;
  byId: string;
}
export interface WireBudgetLine {
  purpose: string;
  unit: number;
  qty: number;
  details: string;
  remark: string;
}
export interface WireBudget {
  id: string;
  program: string;
  guests: number;
  campus: string;
  date: string;
  lines: WireBudgetLine[];
  status: "Draft" | "Submitted" | "Approved" | "Rejected";
  byId: string;
  decidedBy?: string | undefined;
}
export interface WireRepay {
  date: string;
  amount: number;
}
export interface WireKarz {
  id: string;
  empId: string;
  designation: string;
  date: string;
  reason: string;
  amount: number;
  months: number;
  monthly: number;
  approvals: { HR: WireApproval; Manager: WireApproval; "Super Admin": WireApproval };
  signedBy?: Partial<Record<"HR" | "Manager" | "Super Admin", string>> | undefined;
  disbursed?: { date: string; account: WireAccount } | undefined;
  repayments: WireRepay[];
  session: string;
}
export interface WireFinanceState {
  opening: Record<WireAccount, number>;
  petty: WirePetty[];
  bills: WireBill[];
  karz: WireKarz[];
  budgets: WireBudget[];
}
