import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronRight, LogOut, Menu } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Brand, PoweredBy } from "./Brand";
import { TaskNavigator } from "./TaskNavigator";
import { Button } from "@/components/ui/button";
import { SAVE_FAILED_EVENT } from "@/lib/browser-store";
import { getSection, SECTIONS } from "@/lib/modules";

import { PrintLetterhead } from "./PrintLetterhead";
export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Optional group heading shown in the sidebar (e.g. "Administration"). */
  group?: string;
}

const MOBILE_TABS = 4;

/**
 * The one app frame used by every area (student portal, staff, admin):
 * dark brand sidebar on desktop, sticky header, bottom tab bar on phones
 * (first 4 items + "More" sheet when there are more).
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
  const [more, setMore] = useState(false);
  const [taskSection, setTaskSection] = useState<string | null>(null);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  const overflow = nav.length > MOBILE_TABS + 1;
  const tabs = overflow ? nav.slice(0, MOBILE_TABS) : nav;
  const rest = overflow ? nav.slice(MOBILE_TABS) : [];
  const restActive = rest.some((n) => path.startsWith(n.to));
  const groups = [...new Set(nav.map((n) => n.group ?? ""))];
  const activeTaskSection = taskSection ? getSection(taskSection) : undefined;
  const currentSection = SECTIONS.find((section) =>
    section.menus.some((menu) => menu.pages.some((page) => page.built === path)),
  );

  useEffect(() => {
    const open = (event: Event) => setTaskSection((event as CustomEvent<string>).detail);
    window.addEventListener("rooh:open-task-navigator", open);
    return () => window.removeEventListener("rooh:open-task-navigator", open);
  }, []);

  useEffect(() => {
    const warn = () =>
      toast.error(
        "This browser could not save your last entry. Do not close this page; free some space and enter it again.",
        { id: SAVE_FAILED_EVENT },
      );
    window.addEventListener(SAVE_FAILED_EVENT, warn);
    return () => window.removeEventListener(SAVE_FAILED_EVENT, warn);
  }, []);

  const sectionId = (to: string) =>
    to.startsWith("/staff/m/") ? to.slice("/staff/m/".length) : undefined;
  const openSection = (to: string) => {
    const id = sectionId(to);
    if (id) setTaskSection(id);
  };

  return (
    <div className="min-h-screen lg:flex">
      <aside className="print:hidden sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto bg-sidebar p-5 text-sidebar-foreground lg:flex">
        <Brand light className="h-10" />
        <nav className="mt-8 space-y-5">
          {groups.map((g) => (
            <div key={g} className="space-y-1">
              {g && (
                <p className="px-3 pb-1 text-[10px] font-semibold tracking-[0.15em] text-sidebar-foreground/50 uppercase">
                  {g}
                </p>
              )}
              {nav
                .filter((n) => (n.group ?? "") === g)
                .map((n) =>
                  sectionId(n.to) ? (
                    <Button
                      key={n.to}
                      variant="ghost"
                      aria-label={`Open ${n.label} tasks`}
                      onClick={() => openSection(n.to)}
                      className={`h-auto w-full justify-start rounded-xl px-3 py-2.5 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${path.startsWith(n.to) || currentSection?.id === sectionId(n.to) ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""}`}
                    >
                      <n.icon className="size-4" />
                      <span className="min-w-0 flex-1 truncate text-left">{n.label}</span>
                      <ChevronRight className="size-4 opacity-50" />
                    </Button>
                  ) : (
                    <Link
                      key={n.to}
                      to={n.to}
                      activeOptions={{ exact: !!n.exact }}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition hover:bg-sidebar-accent"
                      activeProps={{
                        className: "bg-sidebar-accent text-sidebar-accent-foreground",
                      }}
                    >
                      <n.icon className="size-4" /> {n.label}
                    </Link>
                  ),
                )}
            </div>
          ))}
        </nav>
        <button
          onClick={onLogout}
          className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-sidebar-accent"
        >
          <LogOut className="size-4" /> Sign out
        </button>
        <div className="mt-3 flex justify-center border-t border-sidebar-accent/70 pt-4 pb-1">
          <PoweredBy variant="dark" />
        </div>
      </aside>

      <Sheet
        open={Boolean(activeTaskSection)}
        onOpenChange={(open) => {
          if (!open) setTaskSection(null);
        }}
      >
        <SheetContent
          side="left"
          overlayClassName="lg:left-64"
          className="task-navigator-sheet h-full w-[min(92vw,26rem)] p-0 sm:max-w-[26rem] [&>button]:right-4 [&>button]:top-5"
        >
          {activeTaskSection && (
            <TaskNavigator section={activeTaskSection} onNavigate={() => setTaskSection(null)} />
          )}
        </SheetContent>
      </Sheet>

      <div className="min-w-0 flex-1 pb-28 lg:pb-0">
        <header className="print:hidden sticky top-0 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b bg-background/80 px-4 py-2.5 backdrop-blur-xl sm:flex sm:justify-between sm:px-8 sm:py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-hero font-bold text-primary-foreground shadow-soft">
              {initials}
            </div>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[15px] font-semibold text-primary">{user.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                <span className="sm:hidden">{user.subtitle.split(" · ")[0]}</span>
                <span className="hidden sm:inline">{user.subtitle}</span>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {actions}
            <button
              onClick={onLogout}
              className="grid size-10 place-items-center rounded-full border bg-card lg:hidden"
              aria-label="Sign out"
            >
              <LogOut className="size-4 text-primary" />
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-8">
          <PrintLetterhead />
          {children}
        </main>
        <footer className="print:hidden flex justify-center px-4 pb-4 lg:hidden">
          <PoweredBy variant="light" />
        </footer>
      </div>

      <nav
        className="print:hidden fixed inset-x-3 bottom-3 z-30 grid rounded-[1.75rem] border bg-card/90 p-1.5 shadow-soft backdrop-blur-xl lg:hidden"
        style={{
          gridTemplateColumns: `repeat(${tabs.length + (overflow ? 1 : 0)}, minmax(0, 1fr))`,
          marginBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {tabs.map((n) =>
          sectionId(n.to) ? (
            <button
              key={n.to}
              type="button"
              onClick={() => openSection(n.to)}
              aria-label={n.label}
              className="min-w-0"
            >
              <TabInner
                icon={n.icon}
                label={n.label}
                active={path.startsWith(n.to) || currentSection?.id === sectionId(n.to)}
              />
            </button>
          ) : (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: !!n.exact }}
              aria-label={n.label}
              className="min-w-0"
            >
              {({ isActive }) => <TabInner icon={n.icon} label={n.label} active={isActive} />}
            </Link>
          ),
        )}
        {overflow && (
          <button
            type="button"
            onClick={() => setMore(true)}
            aria-label="More sections"
            className="min-w-0"
          >
            <TabInner icon={Menu} label="More" active={restActive} />
          </button>
        )}
      </nav>

      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-3xl pb-8">
          <SheetHeader>
            <SheetTitle className="text-primary">All sections</SheetTitle>
          </SheetHeader>
          <div className="grid grid-cols-3 gap-3 px-4">
            {rest.map((n) =>
              sectionId(n.to) ? (
                <Button
                  key={n.to}
                  variant="outline"
                  onClick={() => {
                    setMore(false);
                    openSection(n.to);
                  }}
                  className="h-auto min-h-24 flex-col gap-2 rounded-2xl p-3 text-center text-xs whitespace-normal"
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-soft">
                    <n.icon className="size-5 text-brand" />
                  </span>
                  {n.label}
                </Button>
              ) : (
                <Link
                  key={n.to}
                  to={n.to}
                  onClick={() => setMore(false)}
                  className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-4 text-center text-xs font-medium"
                  activeProps={{ className: "border-brand text-primary" }}
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-soft">
                    <n.icon className="size-5 text-brand" />
                  </span>
                  {n.label}
                </Link>
              ),
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Phone tab labels must fit one line: "Admissions & Students" → "Students". */
const shortLabel = (label: string) => {
  const map: Record<string, string> = {
    "Front Office": "Front",
    "Admissions & Students": "Students",
    "Exams & Results": "Exams",
    "Finance & Accounts": "Finance",
    "Store & Operations": "Store",
    "HR & Payroll": "HR",
  };
  return map[label] ?? (label.includes(" & ") ? label.split(" & ").pop()! : label);
};

function TabInner({
  icon: Icon,
  label,
  active,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
}) {
  return (
    <span
      className={`flex flex-col items-center gap-0.5 rounded-[1.25rem] px-1 py-1.5 text-[10.5px] font-semibold transition ${active ? "bg-primary text-primary-foreground shadow-soft" : "text-muted-foreground"}`}
    >
      <Icon className={`size-5 ${active ? "text-brand" : ""}`} />
      <span className="block w-full truncate text-center">{shortLabel(label)}</span>
    </span>
  );
}
