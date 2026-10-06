import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { LayoutDashboard, ListChecks, Target, FolderDown } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { EmployeeContext } from "@/components/app/context";
import { clearSession, useEmployee } from "@/lib/session";

export const Route = createFileRoute("/staff")({
  head: () => ({ meta: [{ title: "Staff Workspace — ROOH International School" }, { name: "robots", content: "noindex" }] }),
  component: StaffLayout,
});

const NAV: NavItem[] = [
  { to: "/staff", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/staff/checklist", label: "Checklist", icon: ListChecks },
  { to: "/staff/performance", label: "KPI", icon: Target },
  { to: "/staff/documents", label: "Documents", icon: FolderDown },
];

function StaffLayout() {
  const emp = useEmployee();
  const navigate = useNavigate();
  useEffect(() => {
    if (emp === null) navigate({ to: "/", replace: true });
  }, [emp, navigate]);
  if (!emp) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;
  const logout = () => { clearSession(); navigate({ to: "/", replace: true }); };

  return (
    <EmployeeContext.Provider value={emp}>
      <AppShell nav={NAV} user={{ name: emp.name, subtitle: `${emp.designation} · ${emp.id}` }} onLogout={logout}>
        <Outlet />
      </AppShell>
    </EmployeeContext.Provider>
  );
}
