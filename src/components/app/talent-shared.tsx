// Fields, tones and server-loading helpers shared by the HR Evaluation, Recruitment and Daily Task pages.
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { inputCls } from "./forms";
import { ServerState } from "./settings-ui";
import { usePayroll } from "@/lib/payroll-store";
import { refreshTalent, useTalentData } from "@/lib/talent-client";
import type { TalentData, TalentStaff } from "@/lib/talent-rules";

export const lbl = "block space-y-1.5 text-xs font-semibold text-muted-foreground";
export const btn =
  "h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground transition hover:opacity-90 disabled:opacity-50";
export const ratingTone = (r: string) =>
  (r === "Excellent" ? "success" : r === "Good" ? "info" : r === "Fair" ? "brand" : "danger") as
    "success" | "info" | "brand" | "danger";
export const statusTone = (s: string) =>
  (["Approved", "Recruited", "Done", "Filled"].includes(s)
    ? "success"
    : ["Rejected", "Not Recruited"].includes(s)
      ? "danger"
      : ["Call for Interview", "Interview Done", "In progress"].includes(s)
        ? "info"
        : "neutral") as "success" | "danger" | "info" | "neutral";

export function Sel({
  label,
  value,
  onChange,
  options,
  placeholder = "Select",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly (string | { value: string; label: string })[];
  placeholder?: string;
}) {
  return (
    <label className={lbl}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputCls}
        aria-label={label}
      >
        <option value="">{placeholder}</option>
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
export function Txt({
  label,
  value,
  onChange,
  max = 120,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
  type?: string;
}) {
  return (
    <label className={lbl}>
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, max))}
        className={inputCls}
      />
    </label>
  );
}

/** Shows the page only with what the school server holds; never an empty list that was not loaded. */
export function HRData({ children }: { children: (data: TalentData) => ReactNode }) {
  const { data, failed } = useTalentData();
  if (!data) return <ServerState failed={failed} onRetry={() => void refreshTalent()} />;
  return <>{children(data)}</>;
}

export function useDepts(staff: TalentStaff[]) {
  const d = usePayroll((s) => s.departments).map((x) => x.name);
  return [...new Set([...d, ...staff.map((e) => e.department).filter(Boolean)])];
}

export const staffName = (staff: TalentStaff[]) => (id: string) =>
  staff.find((e) => e.id === id) ?? { id, name: id || "—" };

export const staffOptions = (staff: TalentStaff[]) =>
  staff.filter((e) => e.active).map((e) => ({ value: e.id, label: `${e.name} (${e.id})` }));

/** One write at a time. Success is announced only after the server has said it saved. */
export function useSave() {
  const [busy, setBusy] = useState(false);
  const save = async (write: () => Promise<string | null>, ok: string) => {
    setBusy(true);
    try {
      const error = await write();
      if (error) toast.error(error);
      else toast.success(ok);
      return !error;
    } finally {
      setBusy(false);
    }
  };
  return { busy, save };
}
