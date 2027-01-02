import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Home,
  BookOpen,
  Wallet,
  UserRound,
  Bell,
  AlertTriangle,
  Lock,
  CalendarDays,
  Trophy,
  Award,
  Newspaper,
  Info,
  ShieldCheck,
  FileText,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { clearSession, useStudent } from "@/lib/session";
import { guardianSignOutFn } from "@/lib/guardian-login.functions";
import { feeSummary, fmtDate, taka } from "@/lib/portal-data";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { PortalStudentContext as Ctx } from "@/components/app/context";

export const Route = createFileRoute("/portal")({
  head: () => ({
    meta: [
      { title: "Student Portal — ROOH International School" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PortalLayout,
});

const NAV: NavItem[] = [
  { to: "/portal", label: "Home", icon: Home, exact: true, group: "Main" },
  { to: "/portal/academics", label: "Academics", icon: BookOpen, group: "Main" },
  { to: "/portal/fees", label: "Fees", icon: Wallet, group: "Main" },
  { to: "/portal/calendar", label: "Calendar", icon: CalendarDays, group: "Main" },
  { to: "/portal/canteen", label: "Canteen", icon: UtensilsCrossed, group: "School" },
  { to: "/portal/profile", label: "Profile", icon: UserRound, group: "Student" },
  { to: "/portal/results", label: "Results", icon: Trophy, group: "Student" },
  { to: "/portal/clubs", label: "ECA & Club", icon: Award, group: "School" },
  { to: "/portal/events", label: "Events & News", icon: Newspaper, group: "School" },
  { to: "/portal/about", label: "About ROOH", icon: Info, group: "School" },
  { to: "/portal/privacy", label: "Privacy", icon: ShieldCheck, group: "Help" },
  { to: "/portal/terms", label: "Terms", icon: FileText, group: "Help" },
  { to: "/portal/account-delete", label: "Delete account", icon: Trash2, group: "Help" },
];

function PortalLayout() {
  const portal = useStudent();
  const student = portal.status === "ok" ? portal.student : null;
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [popup, setPopup] = useState(false);
  const [ribbon, setRibbon] = useState(false);

  // Only "signed-out" ends the browser login; a database outage leaves the guardian signed in.
  useEffect(() => {
    if (portal.status === "signed-out") clearSession();
    if (portal.status === "signed-out" || portal.status === "no-login")
      navigate({ to: "/", replace: true });
  }, [portal.status, navigate]);

  useEffect(() => {
    if (student && feeSummary(student).due.length)
      setRibbon(!sessionStorage.getItem("fee-ribbon-" + student.id));
  }, [student, navigate]);

  if (portal.status === "unavailable")
    return (
      <div className="grid min-h-screen place-content-center gap-4 px-4 text-center text-muted-foreground">
        <p role="alert">The school server could not be reached. Please try again.</p>
        <Button variant="outline" onClick={portal.retry}>
          Try again
        </Button>
      </div>
    );
  if (!student)
    return (
      <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>
    );
  const fs = feeSummary(student);
  const onFees = path.startsWith("/portal/fees");
  const logout = () => {
    void guardianSignOutFn().catch(() => undefined);
    clearSession();
    navigate({ to: "/", replace: true });
  };

  return (
    <Ctx.Provider value={student}>
      <AppShell
        nav={NAV}
        user={{
          name: student.name,
          subtitle: `${student.className}-${student.section} · ${student.id}`,
        }}
        onLogout={logout}
        actions={
          <button
            onClick={() => setPopup(fs.due.length > 0)}
            className="relative rounded-full p-2.5 hover:bg-muted"
            aria-label="Notifications"
          >
            <Bell className="size-5 text-primary" />
            {fs.due.length > 0 && (
              <span className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold text-brand-foreground ring-2 ring-background">
                {fs.due.length}
              </span>
            )}
          </button>
        }
      >
        {ribbon && !fs.locked && fs.due.length > 0 && (
          <div
            role="status"
            className={`mb-4 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${fs.overdue.length ? "border-destructive/30 bg-destructive/10" : "border-brand/30 bg-brand-soft"}`}
          >
            <AlertTriangle
              className={`size-5 shrink-0 ${fs.overdue.length ? "text-destructive" : "text-brand"}`}
            />
            <p className="min-w-0 flex-1 text-primary">
              <b>{taka(fs.total)} fee due</b>
              {fs.nextDue && (
                <span className="text-muted-foreground">
                  {" "}
                  · please pay before {fmtDate(fs.nextDue.dueDate)}
                </span>
              )}
            </p>
            <Link
              to="/portal/fees"
              className="rounded-xl bg-brand px-3 py-1.5 text-xs font-semibold text-brand-foreground"
            >
              Pay / details
            </Link>
            <button
              type="button"
              onClick={() => {
                setRibbon(false);
                sessionStorage.setItem("fee-ribbon-" + student.id, "1");
              }}
              className="rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
              aria-label="Hide fee reminder"
            >
              Hide
            </button>
          </div>
        )}
        {fs.locked && !onFees ? <LockedScreen total={fs.total} /> : <Outlet />}
      </AppShell>

      <Dialog open={popup} onOpenChange={setPopup}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <div
              className={`mx-auto mb-2 grid size-14 place-items-center rounded-full ${fs.overdue.length ? "bg-destructive/10" : "bg-brand-soft"}`}
            >
              <AlertTriangle
                className={`size-7 ${fs.overdue.length ? "text-destructive" : "text-brand"}`}
              />
            </div>
            <DialogTitle className="text-center">
              {fs.overdue.length ? "Fees overdue" : "Fee payment due"}
            </DialogTitle>
            <DialogDescription className="text-center">
              {fs.locked
                ? "The due date has passed. Portal access is paused until the dues are cleared."
                : fs.nextDue &&
                  `Please pay before ${fmtDate(fs.nextDue.dueDate)} to keep full access to the portal.`}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl bg-muted p-4">
            {fs.due.map((f) => (
              <div key={f.id} className="flex justify-between py-1 text-sm">
                <span>
                  {f.month} · {f.type}
                </span>
                <span className="font-medium">{taka(f.amount)}</span>
              </div>
            ))}
            <div className="mt-2 flex justify-between border-t pt-2 font-bold text-primary">
              <span>Total due</span>
              <span>{taka(fs.total)}</span>
            </div>
          </div>
          <Button
            asChild
            className="h-11 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
            onClick={() => setPopup(false)}
          >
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
      <div className="mx-auto grid size-16 place-items-center rounded-full bg-destructive/10">
        <Lock className="size-8 text-destructive" />
      </div>
      <h1 className="mt-5 text-xl font-bold text-primary">Portal access paused</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        There are overdue fees of{" "}
        <span className="font-semibold text-foreground">{taka(total)}</span>. Details will be
        available again as soon as the payment is recorded.
      </p>
      <Button
        asChild
        className="mt-6 h-11 w-full rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
      >
        <Link to="/portal/fees">See dues & how to pay</Link>
      </Button>
    </div>
  );
}
