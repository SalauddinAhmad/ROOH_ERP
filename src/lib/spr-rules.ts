// Hifz/Arabic progress (SPR), ECA clubs and the Library: types and rules shared by the server and the
// screens. The server (spr.server.ts) applies these; the screens only show what it holds.
import { DAY_MS } from "./dates";

export const PROGRAMS = ["Hifz", "Arabic"] as const;
export type Program = (typeof PROGRAMS)[number];

export interface Halaqa {
  id: string;
  program: Program;
  number: string;
  room: string;
  startDate: string;
  ostadId: string;
  students: string[];
}
/** period = "term:Mid Term" or "month:2026-10". */
export interface Target {
  program: Program;
  halaqaId: string;
  period: string;
  studentId: string;
  target: string;
}
export interface DailyRow {
  daily: string;
  previous: string;
  old: string;
  shobina: string;
  note: string;
}
export interface DailyLog {
  program: Program;
  halaqaId: string;
  date: string;
  term: string;
  rows: Record<string, DailyRow>;
}
export interface Club {
  id: string;
  name: string;
}
export interface ClubMember {
  clubId: string;
  studentId: string;
  session: string;
  since: string;
  active: boolean;
}
export interface LibItem {
  id: string;
  title: string;
  category: string;
  qty: number;
  price: number;
}
export interface StoreReceipt {
  id: string;
  itemName: string;
  category: string;
  campus: string;
  qty: number;
  price: number;
  status: "Pending" | "Approved";
  date: string;
}
export interface Sale {
  id: string;
  itemId: string;
  buyerId: string;
  qty: number;
  amount: number;
  date: string;
}
export type BorrowerKind = "Student" | "Teacher";
export interface Issue {
  id: string;
  kind: BorrowerKind;
  personId: string;
  itemId: string;
  qty: number;
  issueDate: string;
  dueDate: string;
  returnedOn: string;
  fine: number;
}
export interface SprData {
  halaqas: Halaqa[];
  targets: Target[];
  daily: DailyLog[];
  clubs: Club[];
  members: ClubMember[];
  items: LibItem[];
  receipts: StoreReceipt[];
  sales: Sale[];
  issues: Issue[];
  /** Library late fine in taka per day. */
  finePerDay: number;
}
export const EMPTY_SPR: SprData = {
  halaqas: [],
  targets: [],
  daily: [],
  clubs: [],
  members: [],
  items: [],
  receipts: [],
  sales: [],
  issues: [],
  finePerDay: 10,
};

/** Books lent and not yet returned (stock still in hand = qty − these). */
export const outOnLoan = (
  itemId: string,
  s: { issues: readonly Pick<Issue, "itemId" | "qty" | "returnedOn">[] },
) => s.issues.filter((i) => i.itemId === itemId && !i.returnedOn).reduce((a, i) => a + i.qty, 0);

/**
 * Fine rule: ৳10 per day late unless the Super Admin has set another rate. Staff see it as the
 * suggested fine on Item Return.
 */
export const FINE_PER_DAY = 10;
export const MAX_FINE_PER_DAY = 1000;
export const lateFine = (dueDate: string, returnDate: string, perDay = FINE_PER_DAY) =>
  Math.max(0, Math.round((new Date(returnDate).getTime() - new Date(dueDate).getTime()) / DAY_MS)) *
  perDay;

export const MAX_FINE = 100_000;
export const MAX_ISSUE_QTY = 20;
export const MAX_SALE_QTY = 500;

/** A real calendar date written "YYYY-MM-DD". */
export const isDay = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(Date.parse(d)) &&
  new Date(Date.parse(d)).toISOString().slice(0, 10) === d;

export const quantityProblem = (qty: number, max: number): string | null => {
  if (!Number.isInteger(qty) || qty < 1) return "Quantity must be at least 1";
  return qty > max ? `Quantity must be ${max} or less` : null;
};

/** An edited library item; total copies can never drop below the copies still on loan. */
export function itemProblem(
  d: { title: string; category: string; price: number; qty: number },
  onLoan: number,
): string | null {
  const title = d.title.trim(),
    category = d.category.trim();
  if (!title || title.length > 120) return "Title is required (max 120 characters)";
  if (!category || category.length > 60) return "Category is required";
  if (!Number.isFinite(d.price) || d.price < 0) return "Price cannot be negative";
  if (d.price > 10_000_000) return "Price is too large";
  if (!Number.isInteger(d.qty) || d.qty < 0) return "Quantity must be a whole number";
  if (d.qty > 1_000_000) return "Quantity is too large";
  if (d.qty < onLoan) return `Quantity cannot be less than copies on loan (${onLoan})`;
  return null;
}
