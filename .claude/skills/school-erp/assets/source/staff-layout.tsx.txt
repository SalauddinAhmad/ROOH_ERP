import { UrgentNoticeAlert } from "@/components/app/workflow-ui";
import { serverLogout, serverMe } from "@/lib/auth.functions";
import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  LayoutDashboard,
  ListChecks,
  Target,
  FolderDown,
  Clock,
  CalendarOff,
  School,
  Users,
  ClipboardCheck,
  ClipboardList,
  ShieldCheck,
  HandCoins,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { StudentIdSearch } from "@/components/app/StudentId";
import { EmployeeContext } from "@/components/app/context";
import { applyServerCheck, clearSession, isServerSession, useEmployee } from "@/lib/session";
import { refreshFees } from "@/lib/fee-store";
import { loadServerCloses } from "@/lib/finance-store";
import { refreshApprovalLimit } from "@/lib/approval-limit-sync";
import { refreshHr } from "@/lib/hr-payroll-client";
import { refreshApplicants, refreshStudentDesk, refreshStudents } from "@/lib/student-store";
import { ROLE_LABEL, permsOf, useHR, type Permission } from "@/lib/hr-store";
import { SECTIONS, sectionPerm } from "@/lib/modules";

export const Route = createFileRoute("/staff")({
  head: () => ({
    meta: [
      { title: "Staff Workspace — ROOH International School" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffLayout,
});

/** `personal` items are self-service pages; Super Admins (MD/owner) don't get them. */
type Item = NavItem & { perm?: Permission; unless?: Permission; personal?: boolean };

const NAV: Item[] = [
  { to: "/staff", label: "Dashboard", icon: LayoutDashboard, exact: true, group: "My work" },
  {
    to: "/staff/checklist",
    label: "Checklist",
    icon: ListChecks,
    group: "My work",
    personal: true,
  },
  {
    to: "/staff/hr/task-view",
    label: "My tasks",
    icon: ClipboardList,
    group: "My work",
    personal: true,
  },
  { to: "/staff/attendance", label: "Attendance", icon: Clock, group: "My work", personal: true },
  { to: "/staff/leave", label: "Leave", icon: CalendarOff, group: "My work", personal: true },
  {
    to: "/staff/class",
    label: "My Class",
    icon: School,
    group: "My work",
    perm: "class.manage",
    personal: true,
  },
  { to: "/staff/performance", label: "KPI", icon: Target, group: "My work", personal: true },
  {
    to: "/staff/documents",
    label: "Documents",
    icon: FolderDown,
    group: "My work",
    personal: true,
  },
  ...SECTIONS.map((s): Item => ({
    to: `/staff/m/${s.id}`,
    label: s.label,
    icon: s.icon,
    group: "Sections",
    perm: sectionPerm(s.id),
  })),
  // HR signs Karz without the Finance section, so it gets its own link there.
  {
    to: "/staff/finance/karz-approval",
    label: "Karz Approval",
    icon: HandCoins,
    group: "Administration",
    perm: "finance.karz_hr",
    unless: "module.finance",
  },
  { to: "/staff/team", label: "Staff", icon: Users, group: "Administration", perm: "staff.view" },
  {
    to: "/staff/leave-requests",
    label: "Leave Requests",
    icon: ClipboardCheck,
    group: "Administration",
    perm: "leave.approve",
  },
  {
    to: "/staff/roles",
    label: "Roles & Access",
    icon: ShieldCheck,
    group: "Administration",
    perm: "roles.manage",
  },
];

function StaffLayout() {
  const emp = useEmployee();
  const rolePerms = useHR((s) => s.rolePerms);
  const navigate = useNavigate();
  useEffect(() => {
    if (emp === null) navigate({ to: "/", replace: true });
  }, [emp, navigate]);
  // A login made by the central server must still be valid there: on opening, and whenever the tab is used again.
  const empId = emp?.id;
  // Fee charges, receipts and closed months come from the server; read them once a staff member is signed in.
  useEffect(() => {
    if (!empId) return;
    void refreshFees();
    void loadServerCloses();
  }, [empId]);
  // The Chairman may change the approval limit while a tab is open: read it again on each page
  // change and whenever the tab is used again.
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (!empId) return;
    const read = () => void refreshApprovalLimit();
    read();
    window.addEventListener("focus", read);
    return () => window.removeEventListener("focus", read);
  }, [empId, path]);
  // Student records are saved on the server; refresh the cache the same way once signed in.
  useEffect(() => {
    if (empId) {
      void refreshStudents();
      void refreshStudentDesk();
      void refreshApplicants();
      void refreshHr();
    }
  }, [empId]);
  useEffect(() => {
    if (!empId) return;
    let live = true;
    const check = async () => {
      const me = await serverMe().catch(() => ({ status: "error" as const }));
      if (live && !applyServerCheck(me, empId)) navigate({ to: "/", replace: true });
    };
    const onFocus = () => {
      if (isServerSession()) void check();
    };
    void check();
    window.addEventListener("focus", onFocus);
    return () => {
      live = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [empId, navigate]);
  if (!emp)
    return (
      <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>
    );
  const perms = permsOf(emp, { rolePerms });
  const isOwner = emp.role === "super_admin";
  const nav = NAV.filter(
    (n) =>
      (!n.perm || perms.includes(n.perm)) &&
      !(n.unless && perms.includes(n.unless)) &&
      !(isOwner && n.personal),
  ).map((n) => (isOwner && n.group === "My work" ? { ...n, group: "Overview" } : n));
  const logout = () => {
    clearSession();
    // Offline: this browser is signed out anyway and the server session expires by itself.
    // The read is refused after that, which empties the staff and payroll records held in memory.
    void serverLogout()
      .catch(() => {})
      .finally(() => void refreshHr());
    navigate({ to: "/", replace: true });
  };

  return (
    <EmployeeContext.Provider value={emp}>
      <AppShell
        nav={nav}
        user={{
          name: emp.name,
          subtitle: `${ROLE_LABEL[emp.role]} · ${emp.designation} · ${emp.id}`,
        }}
        onLogout={logout}
        actions={
          perms.includes("module.students") ||
          (emp.role === "teacher" && perms.includes("students.view")) ? (
            <StudentIdSearch />
          ) : undefined
        }
      >
        <UrgentNoticeAlert empId={emp.id} />
        <Outlet />
      </AppShell>
    </EmployeeContext.Provider>
  );
}
