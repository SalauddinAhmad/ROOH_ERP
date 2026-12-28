// Pure CSV rules for importing real staff into the employees table. No database here,
// so the rules can be tested without a live server.
import { isRole } from "./hr-store";

export const EMPLOYEE_CSV_HEADER = [
  "employee_id",
  "name",
  "username",
  "role",
  "branch_id",
  "phone",
  "email",
  "password",
] as const;

export type EmployeeRow = {
  line: number;
  employeeId: string;
  name: string;
  username: string | null;
  role: string;
  branchId: string | null;
  phone: string | null;
  email: string | null;
  /** Empty means a random password is generated and printed once by the import script. */
  password: string | null;
};

export type CsvParse = { rows: EmployeeRow[]; errors: string[] };

/** Splits one CSV line into fields; handles quoted fields and doubled quotes. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const MIN_PASSWORD = 8;

/** Reads the CSV text and checks every row. Rows with an error are not returned as rows. */
export function parseEmployeeCsv(text: string): CsvParse {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");
  const errors: string[] = [];
  if (lines.length === 0) return { rows: [], errors: ["The file is empty."] };

  const header = splitCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const missing = EMPLOYEE_CSV_HEADER.filter((h) => !header.includes(h));
  if (missing.length) return { rows: [], errors: [`Missing column(s): ${missing.join(", ")}`] };
  const col = (name: string, cells: string[]) => {
    const v = cells[header.indexOf(name)] ?? "";
    return v === "" ? null : v;
  };

  const rows: EmployeeRow[] = [];
  const seenIds = new Set<string>();
  const seenUsers = new Set<string>();
  lines.slice(1).forEach((raw, idx) => {
    const line = idx + 2;
    const cells = splitCsvLine(raw);
    const employeeId = col("employee_id", cells);
    const name = col("name", cells);
    const role = col("role", cells);
    const username = col("username", cells);
    const password = col("password", cells);
    const before = errors.length;

    if (!employeeId) errors.push(`Line ${line}: employee_id is required.`);
    else if (seenIds.has(employeeId)) errors.push(`Line ${line}: ${employeeId} is listed twice.`);
    if (!name) errors.push(`Line ${line}: name is required.`);
    if (!role || !isRole(role))
      errors.push(`Line ${line}: role "${role ?? ""}" is not a known role.`);
    if (username) {
      const key = username.toLowerCase();
      if (seenUsers.has(key)) errors.push(`Line ${line}: username ${username} is listed twice.`);
      seenUsers.add(key);
    }
    if (password && password.length < MIN_PASSWORD)
      errors.push(`Line ${line}: password must be at least ${MIN_PASSWORD} characters.`);

    if (errors.length === before && employeeId && name && role) {
      seenIds.add(employeeId);
      rows.push({
        line,
        employeeId,
        name,
        username,
        role,
        branchId: col("branch_id", cells),
        phone: col("phone", cells),
        email: col("email", cells),
        password,
      });
    }
  });
  return { rows, errors };
}
