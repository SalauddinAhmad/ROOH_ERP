import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import { DataTable, FilterSelect, GhostBtn, SearchBar, matches } from "@/components/app/forms";
import { toast } from "sonner";
import { fullName, useStudents } from "@/lib/student-store";
import { spr, useSpr } from "@/lib/spr-client";

export const Route = createFileRoute("/staff/academics/eca-members")({
  head: () => ({
    meta: [{ title: "ECA Members — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: EcaMembersPage,
});

function EcaMembersPage() {
  const clubs = useSpr((s) => s.clubs),
    members = useSpr((s) => s.members);
  const studs = useStudents((s) => s.students);
  const [q, setQ] = useState(""),
    [club, setClub] = useState("");
  const rows = members
    .map((m) => ({
      m,
      s: studs.find((x) => x.id === m.studentId),
      club: clubs.find((c) => c.id === m.clubId)?.name ?? "—",
    }))
    .filter(
      (r) => (!club || r.club === club) && matches(q, r.m.studentId, r.s && fullName(r.s), r.club),
    );
  return (
    <AcademicsPage title="ECA Members" subtitle="Everyone enrolled in a club.">
      <Card>
        <SearchBar value={q} onChange={setQ}>
          <FilterSelect
            value={club}
            onChange={setClub}
            options={clubs.map((c) => c.name)}
            placeholder="All clubs"
          />
        </SearchBar>
      </Card>
      <Card title={`Members (${rows.length})`}>
        <DataTable
          rowKey={(r) => `${r.m.clubId}|${r.m.studentId}|${r.m.session}`}
          rows={rows}
          empty="No members yet"
          cols={[
            {
              label: "Student Name",
              cell: (r) => <b className="text-primary">{r.s ? fullName(r.s) : r.m.studentId}</b>,
              primary: true,
            },
            { label: "Student ID", cell: (r) => <StudentIdLink id={r.m.studentId} /> },
            { label: "Class", cell: (r) => (r.s ? `${r.s.className} - ${r.s.section}` : "—") },
            { label: "Session", cell: (r) => r.m.session },
            { label: "Club", cell: (r) => <Pill tone="brand">{r.club}</Pill> },
            {
              label: "Status",
              cell: (r) => (
                <Pill tone={r.m.active ? "success" : "neutral"}>
                  {r.m.active ? "Active" : "Left"}
                </Pill>
              ),
            },
            {
              label: "Action",
              cell: (r) => (
                <GhostBtn
                  onClick={async () => {
                    const err = await spr.setMemberActive({
                      clubId: r.m.clubId,
                      studentId: r.m.studentId,
                      session: r.m.session,
                      active: !r.m.active,
                    });
                    if (err) toast.error(err);
                  }}
                >
                  {r.m.active ? "Mark left" : "Re-activate"}
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
    </AcademicsPage>
  );
}
