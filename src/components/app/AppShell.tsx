import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronRight, LogOut, Menu } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Brand } from "./Brand";
import { TaskNavigator } from "./TaskNavigator";
import { Button } from "@/components/ui/button";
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
  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  const overflow = nav.length > MOBILE_TABS + 1;
  const tabs = overflow ? nav.slice(0, MOBILE_TABS) : nav;
  const rest = overflow ? nav.slice(MOBILE_TABS) : [];
  const restActive = rest.some((n) => path.startsWith(n.to));
  const groups = [...new Set(nav.map((n) => n.group ?? ""))];
  const activeTaskSection = taskSection ? getSection(taskSection) : undefined;
  const currentSection = SECTIONS.find((section) => section.menus.some((menu) => menu.pages.some((page) => page.built === path)));

  useEffect(() => {
    const open = (event: Event) => setTaskSection((event as CustomEvent<string>).detail);
    window.addEventListener("rooh:open-task-navigator", open);
    return () => window.removeEventListener("rooh:open-task-navigator", open);
  }, []);

  const sectionId = (to: string) => to.startsWith("/staff/m/") ? to.slice("/staff/m/".length) : undefined;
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
              {g && <p className="px-3 pb-1 text-[10px] font-semibold tracking-[0.15em] text-sidebar-foreground/50 uppercase">{g}</p>}
              {nav.filter((n) => (n.group ?? "") === g).map((n) => sectionId(n.to) ? (
                <Button key={n.to} variant="ghost" aria-label={`Open ${n.label} tasks`} onClick={() => openSection(n.to)} className={`h-auto w-full justify-start rounded-xl px-3 py-2.5 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${path.startsWith(n.to) || currentSection?.id === sectionId(n.to) ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""}`}>
                  <n.icon className="size-4" /><span className="min-w-0 flex-1 truncate text-left">{n.label}</span><ChevronRight className="size-4 opacity-50" />
                </Button>
              ) : (
                <Link key={n.to} to={n.to} activeOptions={{ exact: !!n.exact }} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition hover:bg-sidebar-accent" activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}>
                  <n.icon className="size-4" /> {n.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <button onClick={onLogout} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-sidebar-accent"><LogOut className="size-4" /> Sign out</button>
      </aside>

      <Sheet open={Boolean(activeTaskSection)} onOpenChange={(open) => { if (!open) setTaskSection(null); }}>
        <SheetContent side="left" overlayClassName="lg:left-64" className="task-navigator-sheet h-full w-[min(92vw,26rem)] p-0 sm:max-w-[26rem] [&>button]:right-4 [&>button]:top-5">
          {activeTaskSection && <TaskNavigator section={activeTaskSection} onNavigate={() => setTaskSection(null)} />}
        </SheetContent>
      </Sheet>

      <div className="min-w-0 flex-1 pb-24 lg:pb-0">
        <header className="print:hidden sticky top-0 z-20 flex items-center justify-between border-b bg-background/85 px-4 py-3 backdrop-blur sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-accent-foreground">{initials}</div>
            <div className="min-w-0 leading-tight">
              <p className="truncate font-semibold text-primary">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {actions}
            <button onClick={onLogout} className="rounded-full p-2.5 hover:bg-muted lg:hidden" aria-label="Sign out"><LogOut className="size-5 text-primary" /></button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-8"><PrintLetterhead />{children}</main>
      </div>

      <nav className="print:hidden pb-safe fixed inset-x-0 bottom-0 z-30 grid border-t bg-card/95 pt-2 backdrop-blur lg:hidden" style={{ gridTemplateColumns: `repeat(${tabs.length + (overflow ? 1 : 0)}, minmax(0, 1fr))` }}>
        {tabs.map((n) => sectionId(n.to) ? (
          <Button key={n.to} variant="ghost" onClick={() => openSection(n.to)} className={`h-auto flex-col gap-1 rounded-none py-1 text-[11px] text-muted-foreground ${path.startsWith(n.to) || currentSection?.id === sectionId(n.to) ? "text-primary" : ""}`}>
            <TabInner icon={n.icon} label={n.label} active={path.startsWith(n.to) || currentSection?.id === sectionId(n.to)} />
          </Button>
        ) : (
          <Link key={n.to} to={n.to} activeOptions={{ exact: !!n.exact }} className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground" activeProps={{ className: "text-primary" }}>
            {({ isActive }) => <TabInner icon={n.icon} label={n.label} active={isActive} />}
          </Link>
        ))}
        {overflow && (
          <button onClick={() => setMore(true)} className={`flex flex-col items-center gap-1 py-1 text-[11px] font-medium ${restActive ? "text-primary" : "text-muted-foreground"}`}>
            <TabInner icon={Menu} label="More" active={restActive} />
          </button>
        )}
      </nav>

      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-3xl pb-8">
          <SheetHeader><SheetTitle className="text-primary">More</SheetTitle></SheetHeader>
          <div className="grid grid-cols-3 gap-3 px-4">
            {rest.map((n) => (
              sectionId(n.to) ? (
                <Button key={n.to} variant="outline" onClick={() => { setMore(false); openSection(n.to); }} className="h-auto min-h-24 flex-col gap-2 rounded-2xl p-3 text-center text-xs whitespace-normal">
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-soft"><n.icon className="size-5 text-brand" /></span>{n.label}
                </Button>
              ) : (
                <Link key={n.to} to={n.to} onClick={() => setMore(false)} className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-4 text-center text-xs font-medium" activeProps={{ className: "border-brand text-primary" }}>
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-soft"><n.icon className="size-5 text-brand" /></span>{n.label}
                </Link>
              )
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function TabInner({ icon: Icon, label, active }: { icon: LucideIcon; label: string; active: boolean }) {
  return (
    <>
      <span className={`grid h-8 w-14 place-items-center rounded-full transition ${active ? "bg-brand-soft" : ""}`}><Icon className={`size-5 ${active ? "text-brand" : ""}`} /></span>
      {label}
    </>
  );
}
