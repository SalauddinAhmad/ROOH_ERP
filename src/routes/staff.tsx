import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { LayoutDashboard, ListChecks, Target, FolderDown, Clock, CalendarOff, School, Users, ClipboardCheck, ShieldCheck } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { EmployeeContext } from "@/components/app/context";
import { clearSession, useEmployee } from "@/lib/session";
import { ROLE_LABEL, permsOf, useHR, type Permission } from "@/lib/hr-store";

export const Route = createFileRoute("/staff")({
  head: () => ({ meta: [{ title: "Staff Workspace — ROOH International School" }, { name: "robots", content: "noindex" }] }),
  component: StaffLayout,
});

const NAV: (NavItem & { perm?: Permission })[] = [
  { to: "/staff", label: "Overview", icon: LayoutDashboard, exact: true, group: "My work" },
  { to: "/staff/checklist", label: "Checklist", icon: ListChecks, group: "My work" },
  { to: "/staff/attendance", label: "Attendance", icon: Clock, group: "My work" },
  { to: "/staff/leave", label: "Leave", icon: CalendarOff, group: "My work" },
  { to: "/staff/class", label: "My Class", icon: School, group: "My work", perm: "class.manage" },
  { to: "/staff/performance", label: "KPI", icon: Target, group: "My work" },
  { to: "/staff/documents", label: "Documents", icon: FolderDown, group: "My work" },
  { to: "/staff/team", label: "Staff", icon: Users, group: "Administration", perm: "staff.view" },
  { to: "/staff/leave-requests", label: "Leave Requests", icon: ClipboardCheck, group: "Administration", perm: "leave.approve" },
  { to: "/staff/roles", label: "Roles & Access", icon: ShieldCheck, group: "Administration", perm: "roles.manage" },
];

function StaffLayout() {
  const emp = useEmployee();
  const rolePerms = useHR((s) => s.rolePerms);
  const navigate = useNavigate();
  useEffect(() => {
    if (emp === null) navigate({ to: "/", replace: true });
  }, [emp, navigate]);
  if (!emp) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;
  const perms = permsOf(emp, { rolePerms } as never);
  const nav = NAV.filter((n) => !n.perm || perms.includes(n.perm));
  const logout = () => { clearSession(); navigate({ to: "/", replace: true }); };

  return (
    <EmployeeContext.Provider value={emp}>
      <AppShell nav={nav} user={{ name: emp.name, subtitle: `${ROLE_LABEL[emp.role]} · ${emp.designation} · ${emp.id}` }} onLogout={logout}>
        <Outlet />
      </AppShell>
    </EmployeeContext.Provider>
  );
}
