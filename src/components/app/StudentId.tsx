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
  const [open, setOpen] = useState(false);
  const go = (e: FormEvent) => {
    e.preventDefault();
    const v = normId(id);
    if (!/^[A-Z0-9-]{3,30}$/.test(v)) return void toast.error("Enter a valid Student ID");
    if (!getStudents().students.some((s) => s.id === v))
      return void toast.error(`No student with ID ${v}`);
    setId("");
    setOpen(false);
    navigate({ to: "/staff/student/$id", params: { id: v } });
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Find student by ID"
        className="grid size-10 place-items-center rounded-full bg-brand text-brand-foreground shadow-soft sm:hidden"
      >
        <Search className="size-4" />
      </button>
      <form
        onSubmit={go}
        role="search"
        className={`${open ? "fixed inset-x-0 top-0 z-40 flex items-center gap-2 border-b bg-background/95 px-4 py-2.5 backdrop-blur-xl" : "hidden"} sm:relative sm:mr-1 sm:flex sm:border-0 sm:bg-transparent sm:p-0`}
      >
        <div className="relative min-w-0 flex-1">
          <IdCard className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-brand" />
          <input
            value={id}
            onChange={(e) => setId(e.target.value.slice(0, 30))}
            placeholder="Student ID…"
            aria-label="Open student by ID"
            autoFocus={open}
            className="h-10 w-full rounded-full border bg-card pr-10 pl-9 text-sm font-semibold uppercase tracking-wide placeholder:font-normal placeholder:normal-case sm:w-56"
          />
          <button
            type="submit"
            aria-label="Open student"
            className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-brand text-brand-foreground"
          >
            <Search className="size-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="shrink-0 px-2 text-sm font-semibold text-muted-foreground sm:hidden"
        >
          Cancel
        </button>
      </form>
    </>
  );
}

/** Clickable Student ID chip used in lists. */
export function StudentIdLink({ id }: { id: string }) {
  return (
    <Link
      to="/staff/student/$id"
      params={{ id }}
      className="rounded-md bg-brand/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary hover:bg-brand/20"
    >
      {id}
    </Link>
  );
}
