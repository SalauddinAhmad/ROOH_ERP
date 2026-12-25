// Shared building blocks. Every screen in every area is composed from these so
// the whole ERP keeps one visual pattern. See docs/design-guide.md.
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { PageTools } from "./PageTools";
import { SECTIONS } from "@/lib/modules";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  action,
  back,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  back?: { section: string; label: string };
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0">
        <BackLink back={back} />
        <h1 className="text-[1.6rem] leading-tight font-bold tracking-tight text-primary sm:text-2xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <PageTools title={title} />
        {action}
      </div>
    </div>
  );
}

export function Card({
  title,
  link,
  action,
  className = "",
  children,
}: {
  title?: string;
  link?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 rounded-3xl border bg-card p-4 shadow-soft sm:p-5 ${className}`}>
      {(title || link || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="font-semibold text-primary">{title}</h2>}
          {link && (
            <Link to={link} className="text-xs font-semibold text-brand">
              View all
            </Link>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  tone = "default",
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string;
  tone?: "default" | "brand" | "success" | "danger";
}) {
  const toneCls = {
    default: "text-primary",
    brand: "text-brand",
    success: "text-success",
    danger: "text-destructive",
  }[tone];
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-soft">
      <span className="grid size-9 place-items-center rounded-xl bg-secondary">
        <Icon className="size-4 text-primary" />
      </span>
      <p className={`mt-3 text-2xl font-bold ${toneCls}`}>{value}</p>
      <p className="text-xs font-medium">{label}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function HeroCard({ children }: { children: ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-hero p-6 text-primary-foreground sm:p-8">
      {children}
      <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-brand/25 blur-3xl" />
    </section>
  );
}

type Tone = "neutral" | "brand" | "success" | "danger" | "info";
export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  const cls = {
    neutral: "bg-muted text-muted-foreground",
    brand: "bg-brand-soft text-accent-foreground",
    success: "bg-success-soft text-success",
    danger: "bg-destructive/10 text-destructive",
    info: "bg-secondary text-secondary-foreground",
  }[tone];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}
    >
      {children}
    </span>
  );
}

export function IconTile({ icon: Icon, tone = "neutral" }: { icon: LucideIcon; tone?: Tone }) {
  const cls = {
    neutral: "bg-muted text-muted-foreground",
    brand: "bg-brand-soft text-brand",
    success: "bg-success-soft text-success",
    danger: "bg-destructive/10 text-destructive",
    info: "bg-secondary text-primary",
  }[tone];
  return (
    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${cls}`}>
      <Icon className="size-5" />
    </span>
  );
}

export function ProgressBar({
  value,
  tone = "brand",
}: {
  value: number;
  tone?: "brand" | "primary" | "success";
}) {
  const bar = { brand: "bg-brand", primary: "bg-primary", success: "bg-success" }[tone];
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted">
      <div
        className={`h-full rounded-full transition-all ${bar}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

/** The single back link for staff pages: a section page goes to the dashboard, a menu page to its section. */
function BackLink({ back }: { back?: { section: string; label: string } | undefined }) {
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/+$/, "") });
  if (!path.startsWith("/staff/")) return null;
  const found = path.startsWith("/staff/m/")
    ? undefined
    : SECTIONS.find((s) =>
        s.menus.some((m) => m.pages.some((p) => "built" in p && p.built === path)),
      );
  const section = back ? { id: back.section, label: back.label } : found;
  const cls =
    "mb-2 inline-flex items-center gap-1 rounded-full border bg-card py-1 pr-3 pl-1.5 text-xs font-semibold text-muted-foreground shadow-soft transition hover:text-brand print:hidden";
  return section ? (
    <Link to="/staff/m/$section" params={{ section: section.id }} className={cls}>
      <ChevronLeft className="size-4 text-brand" /> {section.label}
    </Link>
  ) : (
    <Link to="/staff" className={cls}>
      <ChevronLeft className="size-4 text-brand" /> Dashboard
    </Link>
  );
}
