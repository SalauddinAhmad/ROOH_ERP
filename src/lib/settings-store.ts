// Demo user logins (localStorage). Schools, sessions, ID prefixes and attendance periods are on the
// school server (settings-client.ts); what this browser saved for them stays stored but is not read.
import { createBrowserStore } from "./browser-store";
import type { WithArchive } from "./archive";
import { getEmployee, hashStaffPassword, hr, ROLE_LABEL } from "./hr-store";
import type { Role } from "./staff-data";
import { today } from "./dates";

export interface School {
  id: string;
  name: string;
  type: string;
  phone: string;
  email: string;
  address: string;
}
export interface Session {
  id: string;
  name: string;
  start: string;
  end: string;
}
export interface UserLogin {
  empId: string;
  username: string;
  role: string;
  active: boolean;
  createdOn: string;
}
export interface IdPrefix {
  id: string;
  type: "Employee" | "Student";
  prefix: string;
  session: string;
}
export interface AttPeriod {
  id: string;
  name: string;
  start: string;
  end: string;
  session: string;
}

interface State extends WithArchive {
  schools: School[];
  sessions: Session[];
  activeSession: string;
  users: UserLogin[];
  prefixes: IdPrefix[];
  periods: AttPeriod[];
}
const ADDR = "House 35, Road 05, Sector 13, Uttara, Dhaka";
const seed = (): State => {
  const sessions = Array.from({ length: 6 }, (_, i) => {
    const y = 2025 + i;
    return { id: `S-${y}`, name: `${y}-${y + 1}`, start: `${y}-01-01`, end: `${y}-12-31` };
  });
  return {
    schools: [
      {
        id: "SC-1",
        name: "Rooh International School",
        type: "Primary School",
        phone: "",
        email: "",
        address: ADDR,
      },
      {
        id: "SC-2",
        name: "Rooh Early Years",
        type: "Early Years",
        phone: "",
        email: "",
        address: ADDR,
      },
    ],
    sessions,
    activeSession: "S-2026",
    users: [],
    prefixes: [
      { id: "P1", type: "Student", prefix: "RIS-2026-", session: "2026-2027" },
      { id: "P2", type: "Employee", prefix: "EMP-", session: "2026-2027" },
    ],
    periods: [
      { id: "AP1", name: "Morning shift", start: "07:30", end: "14:30", session: "2026-2027" },
      { id: "AP2", name: "Day shift", start: "08:00", end: "16:00", session: "2026-2027" },
    ],
  };
};

const store = createBrowserStore<State>({ key: "rooh-settings-store-v1", seed });
export const useSettings = store.use;
export const getSettings = store.get;
type R = string | null; // error message or null on success
export const settings = {
  async saveUser(u: Omit<UserLogin, "createdOn">, password: string, isNew: boolean): Promise<R> {
    const username = u.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{4,30}$/.test(username)) return "Username: 4–30 letters, numbers, . _ -";
    const s = store.get();
    if (s.users.some((o) => o.username === username && o.empId !== u.empId))
      return "Username already taken";
    if (isNew && s.users.some((o) => o.empId === u.empId))
      return "This employee already has a login";
    if (!isNew && !s.users.some((o) => o.empId === u.empId)) return "Login not found";
    const employee = getEmployee(u.empId);
    if (!employee) return "Employee not found";
    const role = (Object.keys(ROLE_LABEL) as Role[]).find((key) => ROLE_LABEL[key] === u.role);
    if (!role) return "Choose a valid role";
    if (u.empId === "EMP-000" && (!u.active || role !== "super_admin"))
      return "The Managing Director must remain an active Super Admin";
    if ((isNew || password) && password.length < 8) return "Password must be at least 8 characters";
    if (password.length > 64) return "Password must be at most 64 characters";
    const passwordHash = password ? await hashStaffPassword(password) : undefined;
    // One staff credential/role source; this remains browser-demo control, not server authorization.
    const current = getEmployee(u.empId);
    if (!current) return "Employee not found";
    hr.upsertEmployee({
      ...current,
      role,
      loginActive: u.active,
      authVersion: (current.authVersion ?? 0) + 1,
      ...(passwordHash ? { passwordHash, password: "" } : {}),
    });
    const rec: UserLogin = {
      ...u,
      username,
      createdOn: isNew ? today() : (s.users.find((o) => o.empId === u.empId)?.createdOn ?? ""),
    };
    store.set((st) => ({
      ...st,
      users: isNew ? [...st.users, rec] : st.users.map((o) => (o.empId === u.empId ? rec : o)),
    }));
    return null;
  },
  toggleUser(empId: string): R {
    if (empId === "EMP-000") return "The Managing Director login cannot be disabled";
    const account = store.get().users.find((u) => u.empId === empId),
      employee = getEmployee(empId);
    if (!account || !employee) return "Login not found";
    hr.upsertEmployee({
      ...employee,
      loginActive: !account.active,
      authVersion: (employee.authVersion ?? 0) + 1,
    });
    store.set((s) => ({
      ...s,
      users: s.users.map((o) => (o.empId === empId ? { ...o, active: !o.active } : o)),
    }));
    return null;
  },
  removeUser(empId: string): R {
    if (empId === "EMP-000") return "The Managing Director login cannot be removed";
    const employee = getEmployee(empId);
    if (employee)
      hr.upsertEmployee({
        ...employee,
        loginActive: false,
        password: "",
        passwordHash: undefined,
        authVersion: (employee.authVersion ?? 0) + 1,
      });
    store.set((s) => ({ ...s, users: s.users.filter((o) => o.empId !== empId) }));
    return null;
  },
};

/** Test helper: reset to the empty seed. */
export const __resetSettings = store.reset;
