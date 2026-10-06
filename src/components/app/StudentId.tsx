// Student ID is the master key of the ERP: every record (fees, attendance, marks, halaqa, library…)
// is stored against it, and these two helpers open the full record from anywhere.
import { Link, useNavigate } from "@tanstack/react-router";
import { IdCard, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { getStudents } from "@/lib/student-store";

export const normId = (id: string) => id.trim().toUpperCase();

/** Header box: type a Student ID → open that student's complete record. */
export function StudentIdSearch() {
  const navigate = useNavigate();
  const [id, setId] = useState("");
  const go = (e: FormEvent) => {
    e.preventDefault();
    const v = normId(id);
    if (!/^[A-Z0-9-]{3,30}$/.test(v)) return void toast.error("Enter a valid Student ID");
    if (!getStudents().students.some((s) => s.id === v)) return void toast.error(`No student with ID ${v}`);
    setId(""); navigate({ to: "/staff/student/$id", params: { id: v } });
  };
  return (
    <form onSubmit={go} role="search" className="relative mr-1">
      <IdCard className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-brand" />
      <input value={id} onChange={(e) => setId(e.target.value.slice(0, 30))} placeholder="Student ID…" aria-label="Open student by ID"
        className="h-10 w-36 rounded-full border bg-card pr-9 pl-9 text-sm font-semibold uppercase tracking-wide placeholder:font-normal placeholder:normal-case sm:w-56" />
      <button type="submit" aria-label="Open student" className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-brand text-brand-foreground"><Search className="size-4" /></button>
    </form>
  );
}

/** Clickable Student ID chip used in lists. */
export function StudentIdLink({ id }: { id: string }) {
  return <Link to="/staff/student/$id" params={{ id }} className="rounded-md bg-brand/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary hover:bg-brand/20">{id}</Link>;
}
