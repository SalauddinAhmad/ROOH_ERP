import { Link } from "@tanstack/react-router";
import { ArrowLeft, Inbox } from "lucide-react";
import type { ReactNode } from "react";

/** Frame for every guardian-app inner page: back arrow to Home + title. */
export function PortalPage({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link
          to="/portal"
          aria-label="Back to home"
          className="grid size-11 shrink-0 place-items-center rounded-2xl border bg-card shadow-soft"
        >
          <ArrowLeft className="size-5 text-primary" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold text-primary sm:text-2xl">{title}</h1>
          {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="grid place-items-center gap-2 rounded-3xl border border-dashed bg-card/60 px-6 py-10 text-center">
      <Inbox className="size-8 text-muted-foreground/60" />
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

/** Label/value row; blank values show "Not provided" instead of an empty box. */
export function Field({
  label,
  value,
}: {
  label: string;
  value?: string | number | null | undefined;
}) {
  const v =
    value === undefined || value === null || String(value).trim() === "" ? null : String(value);
  return (
    <div className="flex items-start justify-between gap-4 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`text-right font-medium ${v ? "" : "text-muted-foreground/70 italic"}`}>
        {v ?? "Not provided"}
      </dd>
    </div>
  );
}

export function ListCard({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y rounded-3xl border bg-card px-4 shadow-soft sm:px-5">{children}</div>
  );
}

export const dmy = (d: string) =>
  new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
