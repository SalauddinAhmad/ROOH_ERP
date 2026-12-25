// Demo store for Hifz/Arabic progress (SPR), ECA clubs and the Library (browser localStorage).
// Replace with the school's own API; the server must re-validate input and enforce `module.academics`.
import { useSyncExternalStore } from "react";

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
export interface Issue {
  id: string;
  kind: "Student" | "Teacher";
  personId: string;
  itemId: string;
  qty: number;
  issueDate: string;
  dueDate: string;
  returnedOn: string;
  fine: number;
}

interface State {
  halaqas: Halaqa[];
  targets: Target[];
  daily: DailyLog[];
  clubs: Club[];
  members: ClubMember[];
  items: LibItem[];
  receipts: StoreReceipt[];
  sales: Sale[];
  issues: Issue[];
  seq: number;
}

const KEY = "rooh-spr-store-v1";
const iso = (d = new Date()) => d.toISOString().slice(0, 10);
const seed = (): State => ({
  halaqas: [],
  targets: [],
  daily: [],
  members: [],
  sales: [],
  issues: [],
  seq: 3,
  clubs: [
    "After School Quran Program",
    "Dua & Hadith Competition",
    "STEM Club",
    "Art & Craft Club",
  ].map((name, i) => ({ id: `CL-${i + 1}`, name })),
  items: [
    { id: "LI-1", title: "Bangla Notebook - Big", category: "Stationery", qty: 120, price: 60 },
    { id: "LI-2", title: "English Reader Grade 4", category: "Book", qty: 25, price: 350 },
    { id: "LI-3", title: "Qaida (Noorani)", category: "Book", qty: 40, price: 120 },
  ],
  receipts: [
    {
      id: "SR-1",
      itemName: "Islamic Stories for Kids",
      category: "Book",
      campus: "Campus-1",
      qty: 15,
      price: 250,
      status: "Pending",
      date: iso(),
    },
  ],
});

let state: State | null = null,
  SERVER: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return (SERVER ??= seed());
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...seed(), ...(JSON.parse(raw) as Partial<State>) } : seed();
  } catch {
    state = seed();
  }
  return state;
}
function set(fn: (s: State) => State) {
  state = fn(load());
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* keep in memory */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export function useSpr<T>(select: (s: State) => T): T {
  return select(useSyncExternalStore(subscribe, load, () => (SERVER ??= seed())));
}
export const getSpr = () => load();
const nextId = (p: string) => {
  const n = load().seq + 1;
  set((s) => ({ ...s, seq: n }));
  return `${p}-${String(n).padStart(4, "0")}`;
};

/** Books lent and not yet returned (stock still in hand = qty − these). */
export const outOnLoan = (itemId: string, s: State = load()) =>
  s.issues.filter((i) => i.itemId === itemId && !i.returnedOn).reduce((a, i) => a + i.qty, 0);
/** Fine rule (demo): ৳10 per day late. The real server must apply the same rule. */
export const FINE_PER_DAY = 10;
export const lateFine = (dueDate: string, returnDate: string) =>
  Math.max(
    0,
    Math.round((new Date(returnDate).getTime() - new Date(dueDate).getTime()) / 86400000),
  ) * FINE_PER_DAY;

export const spr = {
  addHalaqa(h: Omit<Halaqa, "id" | "students">) {
    if (
      load().halaqas.some(
        (x) => x.program === h.program && x.number.toLowerCase() === h.number.toLowerCase(),
      )
    )
      return "This halaqa number already exists";
    set((s) => ({
      ...s,
      halaqas: [...s.halaqas, { ...h, id: `HQ-${Date.now().toString(36)}`, students: [] }],
    }));
    return null;
  },
  removeHalaqa(id: string) {
    set((s) => ({ ...s, halaqas: s.halaqas.filter((h) => h.id !== id) }));
  },
  /** A student can be in only one halaqa per program. */
  setStudents(id: string, students: string[]) {
    const h = load().halaqas.find((x) => x.id === id);
    if (!h) return "Halaqa not found";
    const clash = load().halaqas.find(
      (x) =>
        x.id !== id && x.program === h.program && x.students.some((st) => students.includes(st)),
    );
    if (clash) return `Some students are already in halaqa ${clash.number}`;
    set((s) => ({ ...s, halaqas: s.halaqas.map((x) => (x.id === id ? { ...x, students } : x)) }));
    return null;
  },
  saveTargets(program: Program, halaqaId: string, period: string, map: Record<string, string>) {
    set((s) => ({
      ...s,
      targets: [
        ...s.targets.filter(
          (t) => !(t.program === program && t.halaqaId === halaqaId && t.period === period),
        ),
        ...Object.entries(map)
          .filter(([, v]) => v.trim())
          .map(([studentId, target]) => ({
            program,
            halaqaId,
            period,
            studentId,
            target: target.trim().slice(0, 200),
          })),
      ],
    }));
  },
  saveDaily(log: DailyLog) {
    set((s) => ({
      ...s,
      daily: [
        ...s.daily.filter(
          (d) => !(d.program === log.program && d.halaqaId === log.halaqaId && d.date === log.date),
        ),
        log,
      ],
    }));
  },
  addClub(name: string) {
    if (load().clubs.some((c) => c.name.toLowerCase() === name.toLowerCase()))
      return "This club already exists";
    set((s) => ({ ...s, clubs: [...s.clubs, { id: `CL-${Date.now().toString(36)}`, name }] }));
    return null;
  },
  enroll(clubId: string, studentIds: string[], session: string) {
    const have = new Set(
      load()
        .members.filter((m) => m.clubId === clubId)
        .map((m) => m.studentId),
    );
    const add = studentIds.filter((x) => !have.has(x));
    set((s) => ({
      ...s,
      members: [
        ...s.members,
        ...add.map((studentId) => ({ clubId, studentId, session, since: iso(), active: true })),
      ],
    }));
    return add.length;
  },
  toggleMember(clubId: string, studentId: string) {
    set((s) => ({
      ...s,
      members: s.members.map((m) =>
        m.clubId === clubId && m.studentId === studentId ? { ...m, active: !m.active } : m,
      ),
    }));
  },
  approveReceipt(id: string) {
    const r = load().receipts.find((x) => x.id === id);
    if (!r || r.status === "Approved") return;
    set((s) => {
      const hit = s.items.find((i) => i.title.toLowerCase() === r.itemName.toLowerCase());
      const items = hit
        ? s.items.map((i) => (i.id === hit.id ? { ...i, qty: i.qty + r.qty } : i))
        : [
            ...s.items,
            {
              id: `LI-${Date.now().toString(36)}`,
              title: r.itemName,
              category: r.category,
              qty: r.qty,
              price: r.price,
            },
          ];
      return {
        ...s,
        items,
        receipts: s.receipts.map((x) => (x.id === id ? { ...x, status: "Approved" } : x)),
      };
    });
  },
  /** Edit a library item; stock can never drop below copies still on loan. */
  editItem(
    id: string,
    d: { title: string; category: string; price: number; qty: number },
  ): string | null {
    const st = load();
    const it = st.items.find((i) => i.id === id);
    if (!it) return "Item not found";
    const title = d.title.trim(),
      category = d.category.trim();
    if (!title || title.length > 120) return "Title is required (max 120 characters)";
    if (!category || category.length > 60) return "Category is required";
    if (!Number.isFinite(d.price) || d.price < 0) return "Price cannot be negative";
    if (!Number.isInteger(d.qty) || d.qty < 0) return "Quantity must be a whole number";
    if (d.qty < outOnLoan(id, st))
      return `Quantity cannot be less than copies on loan (${outOnLoan(id, st)})`;
    set((s) => ({
      ...s,
      items: s.items.map((i) =>
        i.id === id ? { ...i, title, category, price: d.price, qty: d.qty } : i,
      ),
    }));
    return null;
  },
  /** Delete only items with no issue or sale history, so past records stay intact. */
  removeItem(id: string): string | null {
    const st = load();
    if (!st.items.some((i) => i.id === id)) return "Item not found";
    if (st.issues.some((i) => i.itemId === id) || st.sales.some((x) => x.itemId === id))
      return "This item has issue or sale history and cannot be deleted";
    set((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }));
    return null;
  },
  updateItem(id: string, patch: Partial<LibItem>) {
    set((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  },
  sell(itemId: string, buyerId: string, qty: number) {
    const it = load().items.find((i) => i.id === itemId);
    if (!it) return "Item not found";
    if (qty > it.qty - outOnLoan(itemId)) return `Only ${it.qty - outOnLoan(itemId)} in stock`;
    const id = nextId("SL");
    set((s) => ({
      ...s,
      items: s.items.map((i) => (i.id === itemId ? { ...i, qty: i.qty - qty } : i)),
      sales: [{ id, itemId, buyerId, qty, amount: qty * it.price, date: iso() }, ...s.sales],
    }));
    return null;
  },
  issue(d: Omit<Issue, "id" | "returnedOn" | "fine">) {
    const it = load().items.find((i) => i.id === d.itemId);
    if (!it) return "Item ID not found";
    const free = it.qty - outOnLoan(d.itemId);
    if (d.qty > free) return `Only ${free} available to lend`;
    if (d.dueDate < d.issueDate) return "Return date can’t be before issue date";
    const id = nextId("IS");
    set((s) => ({ ...s, issues: [{ ...d, id, returnedOn: "", fine: 0 }, ...s.issues] }));
    return null;
  },
  returnIssue(id: string, returnedOn: string, fine: number) {
    const i = load().issues.find((x) => x.id === id);
    if (!i) return "Issue ID not found";
    if (i.returnedOn) return "Already returned";
    if (returnedOn < i.issueDate) return "Return date can’t be before issue date";
    set((s) => ({
      ...s,
      issues: s.issues.map((x) => (x.id === id ? { ...x, returnedOn, fine } : x)),
    }));
    return null;
  },
};
