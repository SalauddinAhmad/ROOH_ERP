import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Fingerprint } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import {
  AcademicsPage,
  PickFirst,
  useClassPicker,
  useClassStudents,
} from "@/components/app/academics-ui";
import { DateField } from "@/components/app/DateField";
import { DataTable } from "@/components/app/forms";
import { fullName } from "@/lib/student-store";
import { type Mark } from "@/lib/academic-store";
import { fetchRegister } from "@/lib/academic-records-client";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/attendance-device")({
  head: () => ({
    meta: [
      { title: "Student Attendance Device — ROOH ERP" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DevicePage,
});

/** Card/finger machine punches. Until the school's device is linked, this shows the attendance marked by teachers, read from the server. */
function DevicePage() {
  const pick = useClassPicker();
  const [date, setDate] = useState(today());
  const students = useClassStudents(pick.cls, pick.sec);
  // Marks come from the server register for this class, section and date.
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  useEffect(() => {
    if (!pick.ready) return;
    let live = true;
    void fetchRegister(pick.cls, pick.sec, date).then((m) => {
      if (live) setMarks(m ?? {});
    });
    return () => {
      live = false;
    };
  }, [pick.ready, pick.cls, pick.sec, date]);
  return (
    <AcademicsPage
      title="Student Attendance Device"
      subtitle="Entry records from the attendance machine at the gate."
    >
      <Card>
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <DateField label="" value={date} onChange={setDate} />
          </div>
          {pick.ui}
        </div>
      </Card>
      <div className="flex items-start gap-3 rounded-2xl bg-brand/10 p-4 text-sm">
        <Fingerprint className="size-5 shrink-0 text-brand" />
        <p>
          The attendance machine is not linked yet. Once the school connects it, punch-in times
          appear here automatically. Until then this shows the attendance marked by teachers.
        </p>
      </div>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <Card title={`${pick.cls} - ${pick.sec}`}>
          <DataTable
            rowKey={(s) => s.id}
            rows={students}
            cols={[
              { label: "Student ID", cell: (s) => <StudentIdLink id={s.id} /> },
              {
                label: "Name",
                cell: (s) => <b className="text-primary">{fullName(s)}</b>,
                primary: true,
              },
              { label: "Source", cell: () => "Teacher" },
              {
                label: "Status",
                cell: (s) => {
                  const m = marks[s.id];
                  return m ? (
                    <Pill tone={m === "A" ? "danger" : m === "L" ? "brand" : "success"}>
                      {m === "A" ? "Absent" : m === "L" ? "Late" : "Present"}
                    </Pill>
                  ) : (
                    <Pill>No record</Pill>
                  );
                },
              },
            ]}
          />
        </Card>
      )}
    </AcademicsPage>
  );
}
