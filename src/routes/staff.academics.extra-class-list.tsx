import { toast } from "sonner";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import { FilterSelect, GhostBtn, SearchBar, matches } from "@/components/app/forms";
import { CLASSES, SECTIONS_LIST, fullName, useStudents } from "@/lib/student-store";
import { academicSetup, useAcademics } from "@/lib/academic-setup-client";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/extra-class-list")({
  head: () => ({
    meta: [{ title: "Extra Class List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ExtraListPage,
});

function ExtraListPage() {
  const extras = useAcademics((s) => s.extras);
  const studs = useStudents((s) => s.students);
  const [cls, setCls] = useState(""),
    [sec, setSec] = useState(""),
    [q, setQ] = useState("");
  const nameOf = (id: string) => {
    const s = studs.find((x) => x.id === id);
    return s ? fullName(s) : id;
  };
  const rows = extras
    .filter(
      (e) =>
        (!cls || e.className === cls) &&
        (!sec || e.section === sec) &&
        (!q || e.students.some((id) => matches(q, id, nameOf(id))) || matches(q, e.subject)),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <AcademicsPage
      title="Extra Class List"
      subtitle="All arranged extra classes and their students."
    >
      <Card>
        <SearchBar value={q} onChange={setQ} placeholder="Search student or subject…">
          <FilterSelect value={cls} onChange={setCls} options={CLASSES} placeholder="All classes" />
          <FilterSelect
            value={sec}
            onChange={setSec}
            options={SECTIONS_LIST}
            placeholder="All sections"
          />
        </SearchBar>
      </Card>
      {!rows.length && (
        <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
          No extra classes found.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((e) => (
          <Card
            key={e.id}
            title={`${e.subject} · ${e.className} - ${e.section}`}
            action={
              <GhostBtn
                tone="danger"
                onClick={async () => {
                  if (!confirm(`Delete extra class ${e.subject} on ${e.date}?`)) return;
                  const err = await academicSetup.removeExtra(e.id);
                  if (err) toast.error(err);
                  else toast.success("Extra class deleted");
                }}
              >
                Delete
              </GhostBtn>
            }
          >
            <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <CalendarClock className="size-4" />
              {fmtDate(e.date)} · {e.time}
              <Pill tone={e.date >= today() ? "brand" : "neutral"}>
                {e.date >= today() ? "Upcoming" : "Done"}
              </Pill>
            </div>
            {e.note && <p className="mb-2 text-sm">{e.note}</p>}
            <div className="flex flex-wrap gap-1.5">
              {e.students.map((id) => (
                <span key={id} className="rounded-full bg-muted px-2.5 py-1 text-xs">
                  {nameOf(id)} · {id}
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Set by {e.by}</p>
          </Card>
        ))}
      </div>
    </AcademicsPage>
  );
}
