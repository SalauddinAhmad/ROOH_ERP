import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Brand } from "@/components/app/Brand";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { FilterSelect, PrintBtn, SearchBar, matches, useCampusName } from "@/components/app/forms";
import { CLASSES, SECTIONS_LIST, fullName, useStudents } from "@/lib/student-store";

export const Route = createFileRoute("/staff/students/id-cards")({
  head: () => ({ meta: [{ title: "ID Card Generate — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: IdCardsPage,
});
const TYPES = ["Student ID Card", "Gate Pass Card", "Token", "Credential"] as const;

function IdCardsPage() {
  const all = useStudents((s) => s.students);
  const campus = useCampusName();
  const [q, setQ] = useState(""), [cls, setCls] = useState(""), [sec, setSec] = useState(""), [type, setType] = useState<string>(TYPES[0]);
  const rows = all.filter((s) => s.status === "Active" && (!cls || s.className === cls) && (!sec || s.section === sec) && matches(q, s.id, fullName(s)));
  return (
    <StudentsPage title="ID Card Generate" subtitle="Choose a class, check the cards, then print." action={<PrintBtn label={`Print ${rows.length} cards`} />}>
      <div className="print:hidden"><Card>
        <SearchBar value={q} onChange={setQ} placeholder="Search student…">
          <FilterSelect value={type} onChange={(x) => setType(x || TYPES[0])} options={TYPES} placeholder="Card type" />
          <FilterSelect value={cls} onChange={setCls} options={CLASSES} placeholder="All classes" />
          <FilterSelect value={sec} onChange={setSec} options={SECTIONS_LIST} placeholder="All sections" />
        </SearchBar>
      </Card></div>
      {rows.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No students match</p> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
          {rows.map((s) => (
            <div key={s.id} className="break-inside-avoid overflow-hidden rounded-2xl border bg-card shadow-soft">
              <div className="flex items-center justify-between bg-primary px-4 py-3"><Brand light className="h-7" /><span className="text-[10px] font-bold tracking-widest text-primary-foreground uppercase">{type}</span></div>
              <div className="flex gap-4 p-4">
                <div className="grid size-20 shrink-0 place-items-center rounded-xl bg-brand-soft text-xl font-bold text-accent-foreground">{s.firstName[0]}{s.lastName[0]}</div>
                <dl className="min-w-0 space-y-0.5 text-xs">
                  <dd className="truncate text-sm font-bold text-primary">{fullName(s)}</dd>
                  <dd>ID: <b>{s.id}</b></dd>
                  <dd>Class: {s.className}-{s.section}</dd>
                  <dd>Session: {s.session}</dd>
                  <dd className="truncate text-muted-foreground">{campus(s.branchId, s.buildingId)}</dd>
                  <dd className="text-muted-foreground">Guardian: {s.fatherPhone}</dd>
                </dl>
              </div>
            </div>
          ))}
        </div>
      )}
    </StudentsPage>
  );
}
