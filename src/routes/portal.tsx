import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { createContext, useContext, useEffect, useState } from "react";
import { Home, BookOpen, Wallet, UserRound, LogOut, Bell, AlertTriangle, Lock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { clearSession, useStudent } from "@/lib/session";
import { feeSummary, fmtDate, taka, type Student } from "@/lib/portal-data";
import { Brand } from "./index";

export const Route = createFileRoute("/portal")({
  head: () => ({ meta: [{ title: "Student Portal — ROOH International School" }, { name: "robots", content: "noindex" }] }),
  component: PortalLayout,
});

const Ctx = createContext<Student | null>(null);
export const usePortalStudent = () => useContext(Ctx)!;

const NAV = [
  { to: "/portal", label: "Home", icon: Home, exact: true },
  { to: "/portal/academics", label: "Academics", icon: BookOpen },
  { to: "/portal/fees", label: "Fees", icon: Wallet },
  { to: "/portal/profile", label: "Profile", icon: UserRound },
] as const;

function PortalLayout() {
  const student = useStudent();
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [popup, setPopup] = useState(false);

  useEffect(() => {
    if (student === null) navigate({ to: "/", replace: true });
    if (student && feeSummary(student).due.length && !sessionStorage.getItem("fee-popup-" + student.id)) {
      setPopup(true);
      sessionStorage.setItem("fee-popup-" + student.id, "1");
    }
  }, [student, navigate]);

  if (!student) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;
  const fs = feeSummary(student);
  const onFees = path.startsWith("/portal/fees");
  const logout = () => { clearSession(); navigate({ to: "/", replace: true }); };

  return (
    <Ctx.Provider value={student}>
      <div className="min-h-screen lg:flex">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-sidebar p-5 text-sidebar-foreground lg:flex">
          <Brand light />
          <nav className="mt-10 space-y-1">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} activeOptions={{ exact: "exact" in n }} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition hover:bg-sidebar-accent" activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground" }}>
                <n.icon className="size-4" /> {n.label}
              </Link>
            ))}
          </nav>
          <button onClick={logout} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-sidebar-accent"><LogOut className="size-4" /> Sign out</button>
        </aside>

        <div className="min-w-0 flex-1 pb-24 lg:pb-0">
          <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/85 px-4 py-3 backdrop-blur sm:px-8">
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-full bg-brand-soft font-bold text-accent-foreground">{student.name.split(" ").map((p) => p[0]).join("")}</div>
              <div className="leading-tight">
                <p className="font-semibold text-primary">{student.name}</p>
                <p className="text-xs text-muted-foreground">{student.className}-{student.section} · {student.id}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setPopup(fs.due.length > 0)} className="relative rounded-full p-2.5 hover:bg-muted" aria-label="Notifications">
                <Bell className="size-5 text-primary" />
                {fs.due.length > 0 && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-brand ring-2 ring-background" />}
              </button>
              <button onClick={logout} className="rounded-full p-2.5 hover:bg-muted lg:hidden" aria-label="Sign out"><LogOut className="size-5 text-primary" /></button>
            </div>
          </header>

          <main className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-8">
            {fs.locked && !onFees ? <LockedScreen total={fs.total} /> : <Outlet />}
          </main>
        </div>

        {/* Mobile bottom tab bar */}
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-card/95 pt-2 backdrop-blur lg:hidden">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} activeOptions={{ exact: "exact" in n }} className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium text-muted-foreground" activeProps={{ className: "text-primary" }}>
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

      <Dialog open={popup} onOpenChange={setPopup}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <div className={`mx-auto mb-2 grid size-14 place-items-center rounded-full ${fs.overdue.length ? "bg-destructive/10" : "bg-brand-soft"}`}>
              <AlertTriangle className={`size-7 ${fs.overdue.length ? "text-destructive" : "text-brand"}`} />
            </div>
            <DialogTitle className="text-center">{fs.overdue.length ? "Fees overdue" : "Fee payment due"}</DialogTitle>
            <DialogDescription className="text-center">
              {fs.locked
                ? "The due date has passed. Portal access is paused until the dues are cleared."
                : fs.nextDue && `Please pay before ${fmtDate(fs.nextDue.dueDate)} to keep full access to the portal.`}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl bg-muted p-4">
            {fs.due.map((f) => (
              <div key={f.id} className="flex justify-between py-1 text-sm"><span>{f.month} · {f.type}</span><span className="font-medium">{taka(f.amount)}</span></div>
            ))}
            <div className="mt-2 flex justify-between border-t pt-2 font-bold text-primary"><span>Total due</span><span>{taka(fs.total)}</span></div>
          </div>
          <Button asChild className="h-11 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90" onClick={() => setPopup(false)}>
            <Link to="/portal/fees">View fee details</Link>
          </Button>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}

function LockedScreen({ total }: { total: number }) {
  return (
    <div className="mx-auto mt-6 max-w-md rounded-3xl border bg-card p-8 text-center shadow-soft">
      <div className="mx-auto grid size-16 place-items-center rounded-full bg-destructive/10"><Lock className="size-8 text-destructive" /></div>
      <h1 className="mt-5 text-xl font-bold text-primary">Portal access paused</h1>
      <p className="mt-2 text-sm text-muted-foreground">There are overdue fees of <span className="font-semibold text-foreground">{taka(total)}</span>. Details will be available again as soon as the payment is recorded.</p>
      <Button asChild className="mt-6 h-11 w-full rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/portal/fees">See dues & how to pay</Link></Button>
    </div>
  );
}
