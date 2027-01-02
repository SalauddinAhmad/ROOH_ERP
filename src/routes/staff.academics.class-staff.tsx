import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage, useTeachers } from "@/components/app/academics-ui";
import { DataTable, inputCls } from "@/components/app/forms";
import { classKey } from "@/lib/academic-store";
import { academicSetup, useAcademics } from "@/lib/academic-setup-client";
import { CURRENT_SESSION } from "@/lib/student-store";

export const Route = createFileRoute("/staff/academics/class-staff")({
  head: () => ({
    meta: [
      { title: "Class Teacher & Co-Ordinator — ROOH ERP" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ClassStaffPage,
});

function ClassStaffPage() {
  const sections = useAcademics((s) =>
    s.sections
      .filter((x) => x.approved && x.session === CURRENT_SESSION)
      .sort((a, b) => a.order - b.order || a.section.localeCompare(b.section)),
  );
  const staff = useAcademics((s) => s.staff);
  const teachers = useTeachers();
  const pick = async (key: string, field: "teacherId" | "coordinatorId", val: string) => {
    const [className = "", section = ""] = key.split("|");
    const err = await academicSetup.setClassStaff({
      className,
      section,
      field,
      employeeId: val,
    });
    if (err) return void toast.error(err);
    toast.success("Saved");
  };
  const sel = (key: string, field: "teacherId" | "coordinatorId") => (
    <select
      value={staff.find((x) => x.key === key)?.[field] ?? ""}
      onChange={(e) => pick(key, field, e.target.value)}
      className={`${inputCls} min-w-48`}
    >
      <option value="">Not assigned</option>
      {teachers.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </select>
  );
  const done = sections.filter(
    (s) => staff.find((x) => x.key === classKey(s.className, s.section))?.teacherId,
  ).length;
  return (
    <AcademicsPage
      title="Class Teacher & Co-Ordinator"
      subtitle="One class teacher per section; a co-ordinator can look after several."
    >
      <Card
        title={`${CURRENT_SESSION} classes`}
        action={
          <Pill tone={done === sections.length ? "success" : "brand"}>
            {done}/{sections.length} assigned
          </Pill>
        }
      >
        <DataTable
          rowKey={(r) => r.id}
          rows={sections}
          cols={[
            {
              label: "Class",
              cell: (r) => (
                <b className="text-primary">
                  {r.className} - {r.section}
                </b>
              ),
              primary: true,
            },
            {
              label: "Class Teacher",
              cell: (r) => sel(classKey(r.className, r.section), "teacherId"),
            },
            {
              label: "Class Co-Ordinator",
              cell: (r) => sel(classKey(r.className, r.section), "coordinatorId"),
            },
          ]}
        />
      </Card>
    </AcademicsPage>
  );
}
