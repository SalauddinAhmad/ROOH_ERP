// Guardian (student app) logins, SMS verification codes and account-delete requests.
// Demo: kept in this browser. The real server must hash passwords (bcrypt/argon2),
// send the SMS code itself and enforce the same lockout / expiry / one-pending-request rules.
import { createBrowserStore } from "./browser-store";
import { getFees } from "./fee-store";
import { findStudentRec } from "./student-store";
import { today } from "./dates";

export type Decision = "Pending" | "Approved" | "Rejected";
export interface GuardianLogin {
  studentId: string;
  hash: string;
  active: boolean;
  setOn: string;
  setBy: string;
  phoneVerified: boolean;
}
export interface DeleteRequest {
  id: string;
  studentId: string;
  reason: string;
  requestedOn: string;
  status: Decision;
  decidedBy?: string | undefined;
  decidedOn?: string | undefined;
}
export interface SmsOut {
  id: string;
  to: string;
  studentId: string;
  purpose: "Login code";
  createdOn: string;
  status: "Waiting for SMS service";
}
interface Otp {
  studentId: string;
  codeHash: string;
  expires: number;
  tries: number;
}
interface State {
  logins: GuardianLogin[];
  deleteRequests: DeleteRequest[];
  outbox: SmsOut[];
  otps: Otp[];
}

const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
export const MIN_PASSWORD = 6;
const MAX_FAILS = 5,
  LOCK_MS = 5 * 60_000,
  OTP_MS = 10 * 60_000;

// Sample students start with password 123456 (stored only as a hash).
const seedLogin = (studentId: string, hash: string): GuardianLogin => ({
  studentId,
  hash,
  active: true,
  setOn: "2026-07-01",
  setBy: "EMP-000",
  phoneVerified: false,
});
const seed = (): State => ({
  logins: [
    seedLogin("RIS-2026-001", "fb5af0a03aae7cf5f33bb63c5c4944c612bfb1ba2681f18444c9c119c1f04fc3"),
    seedLogin("RIS-2026-002", "417edb4fe4a23cd2bab61fd490a864497c09623c8d5b6da7e1ac9e33cca8372f"),
    seedLogin("RIS-2026-003", "6065809a23ec9dd5bda3c3cfe69f76c13f28947d794776dd7f3feb5ae0b5551c"),
  ],
  deleteRequests: [],
  outbox: [],
  otps: [],
});

const store = createBrowserStore<State>({ key: "rooh-guardian-store-v1", seed });
export const useGuardians = store.use;
export const getGuardians = store.get;
export function __resetGuardians() {
  fails.clear();
  store.reset();
}

const norm = (id: string) => id.trim().toUpperCase();
async function sha(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const pwHash = (id: string, pw: string) => sha(`rooh-guardian:${norm(id)}:${pw}`);
/** SMS codes start only once an SMS service is connected in Fees & SMS Settings. */
export const smsReady = () => getFees().settings.smsProvider !== "Not connected";
export const guardianPhone = (studentId: string) => {
  const r = findStudentRec(studentId);
  return r ? r.fatherPhone || r.motherPhone : "";
};
export const maskPhone = (p: string) =>
  p.length > 4 ? `${"•".repeat(Math.max(0, p.length - 4))}${p.slice(-4)}` : p;

// Failed-attempt lockout (per Student ID, this browser). The server must enforce it too.
const fails = new Map<string, { n: number; until: number }>();
function locked(id: string) {
  const f = fails.get(id);
  return !!f && f.until > Date.now();
}
function fail(id: string) {
  const f = fails.get(id) ?? { n: 0, until: 0 };
  f.n += 1;
  if (f.n >= MAX_FAILS) {
    f.until = Date.now() + LOCK_MS;
    f.n = 0;
  }
  fails.set(id, f);
}

export type SignIn =
  | { error: string }
  | { studentId: string; needCode: false }
  | { studentId: string; needCode: true; phone: string };

export const guardians = {
  async setPassword(studentId: string, pw: string, by: string): Promise<string | null> {
    const id = norm(studentId);
    if (!findStudentRec(id)) return "Student ID not found";
    if (pw.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters`;
    if (pw.length > 64) return "Password is too long";
    if (/^(\d)\1+$/.test(pw)) return "Choose a less obvious password";
    const hash = await pwHash(id, pw);
    store.set((s) => {
      const cur = s.logins.find((l) => l.studentId === id);
      const next: GuardianLogin = {
        studentId: id,
        hash,
        active: cur?.active ?? true,
        setOn: today(),
        setBy: by,
        phoneVerified: false,
      };
      return {
        ...s,
        logins: cur ? s.logins.map((l) => (l.studentId === id ? next : l)) : [next, ...s.logins],
      };
    });
    return null;
  },
  toggle(studentId: string) {
    store.set((s) => ({
      ...s,
      logins: s.logins.map((l) => (l.studentId === studentId ? { ...l, active: !l.active } : l)),
    }));
  },

  async signIn(rawId: string, pw: string): Promise<SignIn> {
    const id = norm(rawId);
    if (locked(id)) return { error: "Too many wrong tries. Please wait 5 minutes." };
    const login = store.get().logins.find((l) => l.studentId === id);
    const rec = findStudentRec(id);
    if (!login || !rec || !pw || (await pwHash(id, pw)) !== login.hash) {
      fail(id);
      return { error: "Student ID or password is incorrect." };
    }
    if (!login.active)
      return { error: "This app account is closed. Please contact the school office." };
    if (rec.status !== "Active")
      return { error: "This student is no longer active. Please contact the school office." };
    fails.delete(id);
    if (login.phoneVerified || !smsReady()) return { studentId: id, needCode: false };
    const phone = guardianPhone(id);
    if (!phone)
      return { error: "No guardian mobile number on file. Please contact the school office." };
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(
      6,
      "0",
    );
    const codeHash = await sha(`otp:${id}:${code}`);
    store.set((s) => ({
      ...s,
      otps: [
        ...s.otps.filter((o) => o.studentId !== id),
        { studentId: id, codeHash, expires: Date.now() + OTP_MS, tries: 0 },
      ],
      // The code itself is never stored or shown; the server's SMS service sends it.
      outbox: [
        {
          id: uid("SMS-"),
          to: phone,
          studentId: id,
          purpose: "Login code" as const,
          createdOn: new Date().toISOString(),
          status: "Waiting for SMS service" as const,
        },
        ...s.outbox,
      ].slice(0, 200),
    }));
    return { studentId: id, needCode: true, phone: maskPhone(phone) };
  },
  async verifyCode(studentId: string, code: string): Promise<string | null> {
    const otp = store.get().otps.find((o) => o.studentId === studentId);
    if (!otp || otp.expires < Date.now()) return "The code has expired. Please sign in again.";
    if (otp.tries >= MAX_FAILS) return "Too many wrong codes. Please sign in again.";
    if (
      !/^\d{6}$/.test(code.trim()) ||
      (await sha(`otp:${studentId}:${code.trim()}`)) !== otp.codeHash
    ) {
      store.set((s) => ({
        ...s,
        otps: s.otps.map((o) => (o.studentId === studentId ? { ...o, tries: o.tries + 1 } : o)),
      }));
      return "The code is not correct.";
    }
    store.set((s) => ({
      ...s,
      otps: s.otps.filter((o) => o.studentId !== studentId),
      logins: s.logins.map((l) => (l.studentId === studentId ? { ...l, phoneVerified: true } : l)),
    }));
    return null;
  },

  requestDelete(studentId: string, reason: string): string | null {
    const r = reason.trim().slice(0, 500);
    if (r.length < 5) return "Please write a short reason";
    if (store.get().deleteRequests.some((d) => d.studentId === studentId && d.status === "Pending"))
      return "A request is already waiting for the office";
    store.set((s) => ({
      ...s,
      deleteRequests: [
        { id: uid("DR-"), studentId, reason: r, requestedOn: today(), status: "Pending" },
        ...s.deleteRequests,
      ],
    }));
    return null;
  },
  /** Approving closes the app login only; school records are never deleted. */
  decideDelete(id: string, status: "Approved" | "Rejected", by: string) {
    const req = store.get().deleteRequests.find((d) => d.id === id);
    if (!req || req.status !== "Pending") return;
    store.set((s) => ({
      ...s,
      deleteRequests: s.deleteRequests.map((d) =>
        d.id === id ? { ...d, status, decidedBy: by, decidedOn: today() } : d,
      ),
      logins:
        status === "Approved"
          ? s.logins.map((l) => (l.studentId === req.studentId ? { ...l, active: false } : l))
          : s.logins,
    }));
  },
};

/** Called by the student app on every load: a closed or missing login ends the session. */
export const canUsePortal = (studentId: string) => {
  const l = store.get().logins.find((x) => x.studentId === studentId);
  return !!l?.active && findStudentRec(studentId)?.status === "Active";
};
