import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { FeesPage } from "@/components/app/fees-ui";
import {
  DataTable,
  FilterSelect,
  GhostBtn,
  SearchBar,
  SelectField,
  SubmitBtn,
  matches,
  parseForm,
  v,
} from "@/components/app/forms";
import { StudentSelect } from "@/components/app/StudentForm";
import { CLASSES, SECTIONS_LIST, fullName, useStudents } from "@/lib/student-store";
import { fees, useFees } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/fees/extra-list")({
  head: () => ({
    meta: [{ title: "Extra Fee List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ExtraListPage,
});
const schema = z.object({ studentId: v.req(30), facilityId: v.req(30) });

function ExtraListPage() {
  const facilities = useFees((s) => s.facilities.filter((f) => f.approved && f.active));
  const members = useFees((s) => s.members);
  const studs = useStudents((s) => s.students);
  const [q, setQ] = useState(""),
    [cls, setCls] = useState(""),
    [sec, setSec] = useState(""),
    [key, setKey] = useState(0);
  const rows = members
    .map((m) => ({
      m,
      s: studs.find((x) => x.id === m.studentId),
      f: facilities.find((x) => x.id === m.facilityId),
    }))
    .filter(
      (r) =>
        r.s &&
        r.f &&
        (!cls || r.s.className === cls) &&
        (!sec || r.s.section === sec) &&
        matches(q, r.s.id, fullName(r.s)),
    );
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = await fees.join(d.studentId, d.facilityId);
    if (err) return void toast.error(err);
    toast.success("Student enrolled");
    setKey((k) => k + 1);
  };
  return (
    <FeesPage title="Extra Fee List" subtitle="Which students take which extra facility.">
      <Card title="Enrol a student">
        <form
          key={key}
          onSubmit={add}
          className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          noValidate
        >
          <StudentSelect />
          <SelectField
            label="Facility"
            name="facilityId"
            required
            options={facilities.map((f) => ({
              value: f.id,
              label: `${f.name} · ${taka(f.amount)}`,
            }))}
          />
          <SubmitBtn>Enrol</SubmitBtn>
        </form>
      </Card>
      <Card title={`${rows.length} enrolments`}>
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ} placeholder="Search student…">
            <FilterSelect
              value={cls}
              onChange={setCls}
              options={CLASSES}
              placeholder="All classes"
            />
            <FilterSelect
              value={sec}
              onChange={setSec}
              options={SECTIONS_LIST}
              placeholder="All sections"
            />
          </SearchBar>
        </div>
        <DataTable
          rowKey={(r) => r.m.studentId + r.m.facilityId}
          rows={rows}
          cols={[
            { label: "Student ID", cell: (r) => <StudentIdLink id={r.s!.id} /> },
            { label: "Student Name", cell: (r) => fullName(r.s!), primary: true },
            { label: "Class", cell: (r) => `${r.s!.className}-${r.s!.section}` },
            { label: "Facility", cell: (r) => <Pill tone="brand">{r.f!.name}</Pill> },
            { label: "Amount", cell: (r) => taka(r.f!.amount) },
            {
              label: "Action",
              cell: (r) => (
                <GhostBtn
                  tone="danger"
                  onClick={() => void fees.leave(r.m.studentId, r.m.facilityId)}
                >
                  Remove
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
    </FeesPage>
  );
}
