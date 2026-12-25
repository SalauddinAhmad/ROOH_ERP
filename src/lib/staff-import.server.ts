// Rules for the staff command-line tools: scripts/staff-import.ts (CSV list) and scripts/staff-login.ts (one login).
// The import only adds people who are not there yet; it never changes or removes a record and never accepts passwords.
import { ROLE_LABEL, isRole } from "./hr-store";
import { parseCsv } from "./csv";
import type { Role } from "./staff-data";

export interface StaffRow {
  employeeId: string;
  name: string;
  role: Role;
  username: string | null;
  phone: string | null;
  email: string | null;
}
export interface StaffPlan {
  add: StaffRow[];
  skipped: string[];
  ignoredColumns: string[];
  errors: string[];
}

const COLUMNS = ["employee_id", "name", "role", "username", "phone", "email"];
const norm = (s: string) => s.trim().toLowerCase();
const USERNAME = /^[a-z0-9._-]{4,30}$/;
const EMPLOYEE_ID = /^[A-Za-z0-9][A-Za-z0-9/._-]*$/;

export function planStaffImport(
  csv: string,
  existing: { employeeId: string; username: string | null }[],
): StaffPlan {
  const plan: StaffPlan = { add: [], skipped: [], ignoredColumns: [], errors: [] };
  if (csv.includes("\uFFFD"))
    return { ...plan, errors: ['The file is not UTF-8. In Excel choose "CSV UTF-8" when saving.'] };
  // A stray quote (12" pipe) would swallow the rows after it, so only properly quoted cells are accepted.
  if (
    csv
      .replace(/^\uFEFF/, "")
      .replace(/(^|[,;\t\r\n])"(?:[^"]|"")*"(?=[,;\t\r\n]|$)/g, "$1")
      .includes('"')
  )
    return {
      ...plan,
      errors: [
        'A " mark is in the wrong place. Remove the " marks from the list and save it again.',
      ],
    };
  const [head = [], ...rows] = parseCsv(csv);
  const cols = head.map((h) => norm(h).replace(/[^a-z0-9]+/g, "_"));
  for (const c of ["employee_id", "name", "role"])
    if (!cols.includes(c)) plan.errors.push(`Column "${c}" is missing`);
  for (const c of COLUMNS)
    if (cols.indexOf(c) !== cols.lastIndexOf(c)) plan.errors.push(`Column "${c}" appears twice`);
  const secret = head.find((_, i) =>
    /(^|_)(password|passwd|passcode|pass|pwd|pin)(_|$)/.test(cols[i]!),
  );
  if (secret !== undefined)
    plan.errors.push(
      `Remove the column "${secret.trim()}". Passwords are set one by one with scripts/staff-login.ts`,
    );
  if (plan.errors.length) return plan;
  plan.ignoredColumns = head.filter((_, i) => !COLUMNS.includes(cols[i]!));

  const dbIds = new Set(existing.map((e) => norm(e.employeeId)));
  // Login accepts an Employee ID or a username, so one name may never point at two people.
  const taken = new Set([
    ...dbIds,
    ...existing.flatMap((e) => (e.username ? [norm(e.username)] : [])),
  ]);
  const get = (r: string[], c: string) => (r[cols.indexOf(c)] ?? "").replace(/\s+/g, " ").trim();
  const data = rows.map((r, i) => ({ r, line: i + 2 })).filter(({ r }) => r.some((c) => c.trim()));
  const fileIds = new Set<string>();

  for (const { r, line } of data) {
    const bad = (m: string) => plan.errors.push(`Row ${line}: ${m}`);
    const employeeId = get(r, "employee_id"),
      name = get(r, "name"),
      roleText = norm(get(r, "role"));
    if (r.slice(cols.length).some((c) => c.trim()))
      bad("More cells than column titles. A comma inside a cell needs quotes around the cell");
    if (!employeeId) {
      bad("Employee ID is empty");
      continue;
    }
    if (!EMPLOYEE_ID.test(employeeId))
      bad(`Employee ID "${employeeId}" has a space or symbol that is not allowed`);
    if (fileIds.has(norm(employeeId))) {
      bad(`Employee ID ${employeeId} appears twice in the file`);
      continue;
    }
    fileIds.add(norm(employeeId));
    if (dbIds.has(norm(employeeId))) {
      plan.skipped.push(employeeId);
      continue;
    }
    if (taken.has(norm(employeeId))) bad(`Employee ID ${employeeId} is already someone's username`);
    if (!name) bad("Name is empty");
    else if (name.includes("?") || !/\p{L}/u.test(name))
      bad(`Name "${name}" is not readable. In Excel choose "CSV UTF-8" when saving`);
    const role = (Object.keys(ROLE_LABEL) as Role[]).find(
      (k) => k === roleText || norm(ROLE_LABEL[k]) === roleText,
    );
    if (!role)
      bad(`Role "${get(r, "role")}" is not known. Use: ${Object.keys(ROLE_LABEL).join(", ")}`);
    if (role === "super_admin")
      bad("A Super Admin cannot be imported. Create that login with scripts/staff-login.ts");
    const username = norm(get(r, "username")) || null,
      phone = get(r, "phone") || null,
      email = norm(get(r, "email")) || null;
    if (username && !USERNAME.test(username)) bad("Username: 4–30 letters, numbers, . _ -");
    if (username && username !== norm(employeeId) && taken.has(username))
      bad(`Username ${username} is already used`);
    if (phone && !/^(\+|0|880)[\d -]{6,18}$/.test(phone))
      bad(`Phone "${phone}" is not valid (Excel may have removed the first 0)`);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad(`Email "${email}" is not valid`);
    taken.add(norm(employeeId));
    if (username) taken.add(username);
    if (role) plan.add.push({ employeeId, name, role, username, phone, email });
  }
  // One wrong row stops the whole file, so a list is never half loaded.
  if (plan.errors.length) plan.add = [];
  return plan;
}

export type LoginPlan =
  | { error: string }
  | { create: { employeeId: string; name: string; role: Role; username: string | null } }
  | {
      update: string;
      set: { name?: string; role?: Role; username?: string; loginActive?: true };
      /** Set when the person still cannot sign in after this. */
      warning: string | null;
    };
export interface LoginMatch {
  employeeId: string;
  username: string | null;
  loginActive: boolean;
  status: string;
}

/** One login from the command line. `matches` = rows whose ID or username equals the typed ID or username, ignoring case.
 *  For someone already there only what was typed changes, so a password reset never changes the role by accident. */
export function planStaffLogin(
  typed: {
    id: string;
    name?: string | undefined;
    role?: string | undefined;
    username?: string | undefined;
    /** Turns a switched-off login on again. Never done silently. */
    enable?: boolean | undefined;
  },
  matches: LoginMatch[],
): LoginPlan {
  const id = typed.id.trim(),
    name = typed.name?.trim(),
    role = typed.role?.trim(),
    username = typed.username ? norm(typed.username) : undefined;
  if (role && !isRole(role))
    return { error: `Unknown role "${role}". Use one of: ${Object.keys(ROLE_LABEL).join(", ")}` };
  if (username && !USERNAME.test(username))
    return { error: "Username: 4–30 letters, numbers, . _ -" };
  const same = matches.filter((m) => norm(m.employeeId) === norm(id));
  if (same.length > 1)
    return {
      error: `${same.map((m) => m.employeeId).join(" and ")} differ only in capital letters. Fix this in the database first.`,
    };
  const other = matches.find((m) => m !== same[0]);
  if (other)
    return {
      error: `"${id}"${username ? ` or "${username}"` : ""} already belongs to ${other.employeeId}`,
    };
  const known = same[0];
  if (known) {
    const off = !known.loginActive && !typed.enable;
    return {
      update: known.employeeId,
      set: {
        ...(name && { name }),
        ...(role && { role: role as Role }),
        ...(username && { username }),
        ...(typed.enable && { loginActive: true as const }),
      },
      warning: off
        ? "This login is turned off. Add --enable to turn it on."
        : known.status !== "active"
          ? `This person's status is "${known.status}", so they cannot sign in.`
          : null,
    };
  }
  if (!EMPLOYEE_ID.test(id))
    return { error: `Employee ID "${id}" has a space or symbol that is not allowed` };
  if (!name || !role) return { error: `${id} is new: give the full name and the role` };
  return { create: { employeeId: id, name, role: role as Role, username: username ?? null } };
}
