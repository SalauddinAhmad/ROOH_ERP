import { Link } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Brand } from "./Brand";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

/**
 * The one app frame used by every area (student portal, staff, admin):
 * dark brand sidebar on desktop, sticky header, bottom tab bar on phones.
 */
export function AppShell({
  nav,
  user,
  actions,
  onLogout,
  children,
}: {
  nav: NavItem[];
  user: { name: string; subtitle: string };
  actions?: ReactNode;
  onLogout: () => void;
  children: ReactNode;
}) {
  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar p-5 text-sidebar-foreground lg:flex">
        <Brand light />
        <nav className="mt-10 space-y-1">
          {nav.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: !!n.exact }} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition hover:bg-sidebar-accent" activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}>
              <n.icon className="size-4" /> {n.label}
            </Link>
          ))}
        </nav>
        <button onClick={onLogout} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-sidebar-accent"><LogOut className="size-4" /> Sign out</button>
      </aside>

      <div className="min-w-0 flex-1 pb-24 lg:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/85 px-4 py-3 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-full bg-brand-soft font-bold text-accent-foreground">{initials}</div>
            <div className="leading-tight">
              <p className="font-semibold text-primary">{user.name}</p>
              <p className="text-xs text-muted-foreground">{user.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {actions}
            <button onClick={onLogout} className="rounded-full p-2.5 hover:bg-muted lg:hidden" aria-label="Sign out"><LogOut className="size-5 text-primary" /></button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-8">{children}</main>
      </div>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 pt-2 backdrop-blur lg:hidden" style={{ display: "grid", gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}>
        {nav.map((n) => (
          <Link key={n.to} to={n.to} activeOptions={{ exact: !!n.exact }} className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground" activeProps={{ className: "text-primary" }}>
            {({ isActive }) => (
              <>
                <span className={`grid h-8 w-14 place-items-center rounded-full transition ${isActive ? "bg-brand-soft" : ""}`}><n.icon className={`size-5 ${isActive ? "text-brand" : ""}`} /></span>
                {n.label}
              </>
            )}
          </Link>
        ))}
      </nav>
    </div>
  );
}
