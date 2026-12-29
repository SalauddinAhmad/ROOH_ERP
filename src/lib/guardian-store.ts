// Guardian (student app) logins and account-delete requests.
// Passwords, lockout, open/closed state and SMS login codes live on the server (guardian-login.server.ts,
// sms-otp.server.ts); this browser keeps only a copy of the login list for the screens.
import { createBrowserStore } from "./browser-store";
import { findStudentRec } from "./student-store";
import { today } from "./dates";
import {
  guardianSignInFn,
  guardianVerifyCodeFn,
  listGuardianLoginsFn,
  setGuardianActiveFn,
  setGuardianPasswordFn,
} from "./guardian-login.functions";

export type Decision = "Pending" | "Approved" | "Rejected";
export interface GuardianLogin {
  studentId: string;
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
interface State {
  logins: GuardianLogin[];
  deleteRequests: DeleteRequest[];
}

const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
export const MIN_PASSWORD = 6;

const seed = (): State => ({
  logins: [],
  deleteRequests: [],
});

const store = createBrowserStore<State>({ key: "rooh-guardian-store-v1", seed });
export const useGuardians = store.use;
export const getGuardians = store.get;
export function __resetGuardians() {
  store.reset();
}

const norm = (id: string) => id.trim().toUpperCase();
const serverError = (e: unknown) =>
  e instanceof Error ? e.message : "The school server could not be reached. Nothing was saved.";
/** Keeps this browser's copy of the login list in step with the server's answer. */
function rememberLogin(id: string, phoneVerified: boolean) {
  store.set((s) => {
    const cur = s.logins.find((l) => l.studentId === id);
    const next: GuardianLogin = cur
      ? { ...cur, phoneVerified }
      : { studentId: id, active: true, setOn: today(), setBy: "", phoneVerified };
    return {
      ...s,
      logins: cur ? s.logins.map((l) => (l.studentId === id ? next : l)) : [next, ...s.logins],
    };
  });
}

/** Loads the server's login list (open state, phone check) into this browser's copy. Office screens use it. */
export async function refreshGuardians(): Promise<void> {
  const res = await listGuardianLoginsFn().catch(() => null);
  if (!res) return;
  store.set((s) => {
    const logins = [...s.logins];
    for (const r of res.rows) {
      const i = logins.findIndex((l) => l.studentId === r.studentId);
      const merged: GuardianLogin = {
        studentId: r.studentId,
        active: r.active,
        phoneVerified: r.phoneVerified,
        setOn: i >= 0 ? (logins[i]?.setOn ?? r.updatedAt.slice(0, 10)) : r.updatedAt.slice(0, 10),
        setBy: i >= 0 ? (logins[i]?.setBy ?? "") : "",
      };
      if (i >= 0) logins[i] = merged;
      else logins.push(merged);
    }
    return { ...s, logins };
  });
}

export type SignIn =
  | { error: string }
  | { studentId: string; needCode: false }
  | { studentId: string; needCode: true; phone: string };

export const guardians = {
  async setPassword(studentId: string, pw: string, by: string): Promise<string | null> {
    const id = norm(studentId);
    const res = await setGuardianPasswordFn({ data: { studentId: id, password: pw } }).catch(
      (e: unknown) => ({ ok: false as const, message: serverError(e) }),
    );
    if (!res.ok) return res.message;
    store.set((s) => {
      const cur = s.logins.find((l) => l.studentId === id);
      const next: GuardianLogin = {
        studentId: id,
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
  async toggle(studentId: string): Promise<string | null> {
    const cur = store.get().logins.find((l) => l.studentId === studentId);
    if (!cur) return "Set a password for this student first";
    const res = await setGuardianActiveFn({
      data: { studentId, active: !cur.active },
    }).catch((e: unknown) => ({ ok: false as const, message: serverError(e) }));
    if (!res.ok) return res.message;
    store.set((s) => ({
      ...s,
      logins: s.logins.map((l) => (l.studentId === studentId ? { ...l, active: !l.active } : l)),
    }));
    return null;
  },

  async signIn(rawId: string, pw: string): Promise<SignIn> {
    const id = norm(rawId);
    // The server checks the password, the lockout, the open state, the student's status and, when
    // login codes are on, sends the code to the guardian's phone. Nothing about codes is decided here.
    const res = await guardianSignInFn({ data: { studentId: id, password: pw } }).catch(
      (e: unknown) => ({ ok: false as const, message: serverError(e) }),
    );
    if (!res.ok) return { error: res.message };
    rememberLogin(id, res.phoneVerified);
    if (res.needCode) return { studentId: id, needCode: true, phone: res.phone };
    return { studentId: id, needCode: false };
  },
  /** Checks the code the guardian typed on the server. Returns the reason it failed, or null when it is right. */
  async verifyCode(studentId: string, code: string): Promise<string | null> {
    const id = norm(studentId);
    const res = await guardianVerifyCodeFn({ data: { studentId: id, code: code.trim() } }).catch(
      (e: unknown) => ({ ok: false as const, message: serverError(e) }),
    );
    if (!res.ok) return res.message;
    rememberLogin(id, true);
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
