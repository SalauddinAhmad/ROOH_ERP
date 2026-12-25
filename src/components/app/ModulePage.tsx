import type { ReactNode } from "react";
import { PageHeader } from "./ui";
import { RequirePerm } from "./RequirePerm";
import type { Permission } from "@/lib/hr-store";

/** Frame for every module page: permission gate and page header (which carries the single back link). */
export function ModulePage({
  perm,
  section,
  sectionLabel,
  title,
  subtitle,
  action,
  children,
}: {
  perm: Permission;
  section: string;
  sectionLabel: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <RequirePerm perm={perm}>
      <div className="space-y-5">
        <div className="print:hidden">
          <PageHeader
            title={title}
            {...(subtitle ? { subtitle } : {})}
            action={action}
            back={{ section, label: sectionLabel }}
          />
        </div>
        {children}
      </div>
    </RequirePerm>
  );
}

export function StudentsPage(props: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ModulePage
      perm="module.students"
      section="students"
      sectionLabel="Admissions & Students"
      {...props}
    />
  );
}
