// Shared form + list kit for every ERP module (inputs, validation, tables, print).
import { useState, type ReactNode } from "react";
import { campusLabel, useBranches } from "@/lib/branches-client";
import { Printer, Search } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { amountOf, cleanAmount } from "@/lib/amount";
import type { FileMeta } from "@/lib/student-store";
import { DateField } from "./DateField";

export const inputCls =
  "h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";

/** A number box that keeps what is typed, so a decimal point is never lost. */
export function AmountInput({
  value,
  onChange,
  decimals = 2,
}: {
  value: number;
  onChange: (n: number) => void;
  decimals?: number;
}) {
  const [text, setText] = useState(String(value));
  return (
    <input
      inputMode={decimals ? "decimal" : "numeric"}
      value={amountOf(text) === value ? text : String(value)}
      maxLength={12}
      onChange={(e) => {
        const next = cleanAmount(e.target.value, { decimals });
        setText(next);
        onChange(amountOf(next));
      }}
      className={inputCls}
    />
  );
}

// ---------- Validation ----------
export const v = {
  req: (max = 80) =>
    z.string().trim().min(1, "is required").max(max, `must be ${max} characters or less`),
  opt: (max = 120) => z.string().trim().max(max, `must be ${max} characters or less`).default(""),
  date: () => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a valid date"),
  phone: () =>
    z
      .string()
      .trim()
      .regex(/^\+?[0-9 -]{7,20}$/, "must be a valid phone number"),
  optPhone: () =>
    z
      .string()
      .trim()
      .regex(/^(\+?[0-9 -]{7,20})?$/, "must be a valid phone number")
      .default(""),
  money: () => z.coerce.number().min(0, "cannot be negative").max(10_000_000, "is too large"),
  oneOf: <T extends readonly [string, ...string[]]>(opts: T) =>
    z.enum(opts, { errorMap: () => ({ message: "must be selected" }) }),
};

const LABELS: Record<string, string> = {};
/** Parse a form with a zod schema; toasts the first problem and returns null on failure. */
export function parseForm<T extends z.ZodTypeAny>(
  schema: T,
  form: HTMLFormElement,
): z.infer<T> | null {
  const raw: Record<string, unknown> = {};
  new FormData(form).forEach((val, key) => {
    if (!(val instanceof File)) raw[key] = val;
  });
  const r = schema.safeParse(raw);
  if (!r.success) {
    const i = r.error.issues[0]!;
    const key = String(i.path[0] ?? "");
    const label =
      form.querySelector(`[name="${CSS.escape(key)}"]`)?.getAttribute("data-label") ??
      LABELS[key] ??
      key;
    toast.error(`${label} ${i.message}`);
    return null;
  }
  return r.data;
}

const MAX_FILE = 5 * 1024 * 1024;
const KINDS = { image: ["image/jpeg", "image/png", "image/webp"], pdf: ["application/pdf"] };
/** Reads a file input; returns undefined (none), FileMeta, or false when invalid (already toasted). */
export function readFile(
  form: HTMLFormElement,
  name: string,
  kinds: (keyof typeof KINDS)[] = ["image", "pdf"],
): FileMeta | undefined | false {
  const f = form.elements.namedItem(name);
  const file = f instanceof HTMLInputElement ? f.files?.[0] : undefined;
  if (!file) return undefined;
  const ok = kinds.flatMap((k) => KINDS[k]);
  if (!ok.includes(file.type)) {
    toast.error(`${file.name}: only ${kinds.join(" / ").toUpperCase()} files are allowed`);
    return false;
  }
  if (file.size > MAX_FILE) {
    toast.error(`${file.name} is larger than 5 MB`);
    return false;
  }
  return { name: file.name.slice(0, 120), size: file.size, type: file.type };
}

// ---------- Inputs ----------
function Wrap({
  label,
  required,
  children,
  className = "",
}: {
  label: string;
  required?: boolean | undefined;
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-xs font-semibold text-muted-foreground">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </span>
      {children}
    </label>
  );
}
type InputProps = { label: string; name: string; required?: boolean; className?: string } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "name"
>;
export function Field({ label, name, required, className, ...rest }: InputProps) {
  if (rest.type === "date")
    return (
      <DateField
        label={label}
        name={name}
        required={required}
        className={className}
        disabled={rest.disabled}
        defaultValue={typeof rest.defaultValue === "string" ? rest.defaultValue : undefined}
      />
    );
  return (
    <Wrap label={label} required={required} className={className}>
      <input
        name={name}
        data-label={label}
        className={inputCls}
        maxLength={rest.type === "number" ? undefined : 120}
        {...rest}
      />
    </Wrap>
  );
}
export function SelectField({
  label,
  name,
  options,
  required,
  defaultValue,
  placeholder = "Select",
  className,
  onChange,
}: {
  label: string;
  name: string;
  options: readonly (string | { value: string; label: string })[];
  required?: boolean;
  defaultValue?: string | undefined;
  placeholder?: string;
  className?: string;
  onChange?: (v: string) => void;
}) {
  return (
    <Wrap label={label} required={required} className={className}>
      <select
        name={name}
        data-label={label}
        defaultValue={defaultValue ?? ""}
        className={inputCls}
        onChange={onChange && ((e) => onChange(e.target.value))}
      >
        <option value="">{placeholder}</option>
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o} value={o}>
              {o}
            </option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </Wrap>
  );
}
export function TextArea({
  label,
  name,
  required,
  defaultValue,
  className,
}: {
  label: string;
  name: string;
  required?: boolean;
  defaultValue?: string | undefined;
  className?: string;
}) {
  return (
    <Wrap label={label} required={required} className={className}>
      <textarea
        name={name}
        data-label={label}
        defaultValue={defaultValue}
        maxLength={1000}
        rows={3}
        className={`${inputCls} h-auto py-2.5`}
      />
    </Wrap>
  );
}
export function FileField({
  label,
  name,
  accept = "image/jpeg,image/png,image/webp,application/pdf",
  className,
}: {
  label: string;
  name: string;
  accept?: string;
  className?: string;
}) {
  return (
    <Wrap label={`${label} (max 5 MB)`} className={className}>
      <input
        type="file"
        name={name}
        accept={accept}
        className="block w-full text-sm file:mr-3 file:h-10 file:rounded-xl file:border-0 file:bg-secondary file:px-4 file:text-sm file:font-semibold file:text-primary"
      />
    </Wrap>
  );
}
/** One select covering every building of every branch: value "branchId|buildingId". */
export function CampusSelect({ defaultValue }: { defaultValue?: string }) {
  const { branches, loaded, failed } = useBranches();
  const opts = branches.flatMap((b) =>
    b.buildings.map((bl) => ({ value: `${b.id}|${bl.id}`, label: `${b.name} · ${bl.name}` })),
  );
  return (
    <SelectField
      // Remounts once the list arrives, so that the default choice is applied to it.
      key={loaded ? "ready" : "loading"}
      label="Branch · Building"
      name="campus"
      required
      options={opts}
      placeholder={loaded ? "Select" : failed ? "Branches could not be loaded" : "Loading…"}
      defaultValue={defaultValue ?? opts[0]?.value}
    />
  );
}
export const campusSchema = z.string().regex(/^[^|]+\|[^|]+$/, "must be selected");
export const splitCampus = (c: string) => {
  const [branchId = "", buildingId = ""] = c.split("|");
  return { branchId, buildingId };
};
export function useCampusName() {
  const { all } = useBranches();
  return (branchId: string, buildingId: string) => campusLabel(all, branchId, buildingId);
}

export function ConfirmBox() {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input
        type="checkbox"
        name="confirm"
        value="yes"
        data-label="Confirmation"
        className="size-5 accent-[var(--color-brand)]"
      />
      Are you sure to submit?
    </label>
  );
}
export const confirmSchema = z.literal("yes", {
  errorMap: () => ({ message: "— please tick “Are you sure to submit?”" }),
});

export function SubmitBtn({ children }: { children: ReactNode }) {
  return (
    <button
      type="submit"
      className="h-12 w-full rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground transition hover:opacity-90 sm:w-auto"
    >
      {children}
    </button>
  );
}
export function GhostBtn({
  children,
  onClick,
  tone = "default",
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: "default" | "danger" | "success";
  disabled?: boolean;
}) {
  const cls = {
    default: "border text-primary hover:bg-muted",
    danger: "text-destructive hover:bg-destructive/10",
    success: "bg-success-soft text-success hover:opacity-90",
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`h-9 rounded-xl px-3 text-xs font-semibold transition disabled:opacity-50 ${cls}`}
    >
      {children}
    </button>
  );
}
export function PrintBtn({ label = "Print" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground print:hidden"
    >
      <Printer className="size-4" /> {label}
    </button>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder = "Search…",
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={80}
          className={`${inputCls} pl-9`}
        />
      </div>
      {children}
    </div>
  );
}
export function FilterSelect({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  placeholder: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputCls} sm:w-44`}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}
export const matches = (q: string, ...fields: (string | number | undefined)[]) => {
  const t = q.trim().toLowerCase();
  return (
    !t ||
    fields.some((f) =>
      String(f ?? "")
        .toLowerCase()
        .includes(t),
    )
  );
};

// ---------- Table (table on desktop, stacked cards on phones) ----------
export interface Col<T> {
  label: string;
  cell: (r: T) => ReactNode;
  primary?: boolean;
}
export function DataTable<T>({
  cols,
  rows,
  rowKey,
  empty = "Nothing here yet",
}: {
  cols: Col<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  empty?: string;
}) {
  if (rows.length === 0)
    return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              {cols.map((c) => (
                <th key={c.label} className="px-3 py-2 font-semibold whitespace-nowrap">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={rowKey(r)} className="hover:bg-muted/40">
                {cols.map((c) => (
                  <td key={c.label} className="px-3 py-3 align-middle">
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y md:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} className="space-y-1.5 py-3">
            {cols.map((c) =>
              c.primary ? (
                <div key={c.label} className="font-semibold text-primary">
                  {c.cell(r)}
                </div>
              ) : (
                <div key={c.label} className="flex justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">{c.label}</span>
                  <span className="text-right">{c.cell(r)}</span>
                </div>
              ),
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function FormGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-xs font-semibold tracking-wide text-brand uppercase">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}
