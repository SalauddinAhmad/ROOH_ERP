import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "./ui";
import { RequirePerm } from "./RequirePerm";
import type { Permission } from "@/lib/hr-store";

/** Frame for every module page: permission gate, back link to its section, page header. */
export function ModulePage({ perm, section, sectionLabel, title, subtitle, action, children }: {
  perm: Permission; section: string; sectionLabel: string; title: string; subtitle?: string; action?: ReactNode; children: ReactNode;
}) {
  return (
    <RequirePerm perm={perm}>
      <div className="space-y-5">
        <Link to="/staff/m/$section" params={{ section }} className="inline-flex items-center gap-1 text-xs font-semibold text-brand print:hidden">
          <ChevronLeft className="size-4" /> {sectionLabel}
        </Link>
        <div className="print:hidden"><PageHeader title={title} {...(subtitle ? { subtitle } : {})} action={action} /></div>
        {children}
      </div>
    </RequirePerm>
  );
}

export function StudentsPage(props: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return <ModulePage perm="module.students" section="students" sectionLabel="Admissions & Students" {...props} />;
}
