import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { FilterSelect, SearchBar, matches } from "@/components/app/forms";
import { CLASSES, SECTIONS_LIST, fullName, useStudents } from "@/lib/student-store";

export const Route = createFileRoute("/staff/students/siblings")({
  head: () => ({
    meta: [{ title: "Sibling List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SiblingsPage,
});
const norm = (p: string) => p.replace(/\D/g, "").slice(-10);

function SiblingsPage() {
  const all = useStudents((s) => s.students);
  const [q, setQ] = useState(""),
    [cls, setCls] = useState(""),
    [sec, setSec] = useState("");
  const groups = Object.values(
    all
      .filter((s) => s.status === "Active")
      .reduce<Record<string, typeof all>>((g, s) => {
        const k = norm(s.fatherPhone);
        (g[k] ??= []).push(s);
        return g;
      }, {}),
  ).filter(
    (g) =>
      g.length > 1 &&
      g.some((s) => (!cls || s.className === cls) && (!sec || s.section === sec)) &&
      g.some((s) => matches(q, s.id, fullName(s), s.fatherName, s.fatherPhone)),
  );

  return (
    <StudentsPage
      title="Sibling List"
      subtitle="Students grouped by the same father's phone number."
    >
      <SearchBar value={q} onChange={setQ} placeholder="Search student…">
        <FilterSelect value={cls} onChange={setCls} options={CLASSES} placeholder="All classes" />
        <FilterSelect
          value={sec}
          onChange={setSec}
          options={SECTIONS_LIST}
          placeholder="All sections"
        />
      </SearchBar>
      {groups.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No siblings found</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {groups.map((g) => (
            <Card
              key={g[0]!.id}
              title={`${g[0]!.fatherName} family`}
              action={<Pill tone="brand">{g.length} children</Pill>}
            >
              <p className="mb-2 text-xs text-muted-foreground">
                {g[0]!.fatherPhone} · {g[0]!.motherName}
              </p>
              <ul className="divide-y">
                {g.map((s) => (
                  <li key={s.id} className="flex justify-between py-2.5 text-sm">
                    <span className="font-medium">{fullName(s)}</span>
                    <span className="text-muted-foreground">
                      {s.id} · {s.className}-{s.section}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </StudentsPage>
  );
}
