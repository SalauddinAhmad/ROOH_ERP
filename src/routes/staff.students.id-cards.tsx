import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { GatePass, IdCardPair, STUDENT_TERMS, validityOf } from "@/components/app/IdCard";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { FilterSelect, PrintBtn, SearchBar, matches, useCampusName } from "@/components/app/forms";
import { CLASSES, SECTIONS_LIST, fullName, useStudents } from "@/lib/student-store";

export const Route = createFileRoute("/staff/students/id-cards")({
  head: () => ({
    meta: [{ title: "ID Card Generate — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: IdCardsPage,
});
const TYPES = ["Student ID Card", "Gate Pass Card", "Token", "Credential"] as const;

function IdCardsPage() {
  const all = useStudents((s) => s.students);
  const campus = useCampusName();
  const [q, setQ] = useState(""),
    [cls, setCls] = useState(""),
    [sec, setSec] = useState(""),
    [type, setType] = useState<string>(TYPES[0]);
  const rows = all.filter(
    (s) =>
      s.status === "Active" &&
      (!cls || s.className === cls) &&
      (!sec || s.section === sec) &&
      matches(q, s.id, fullName(s)),
  );
  return (
    <StudentsPage
      title="ID Card Generate"
      subtitle="Choose a class, check the cards, then print."
      action={<PrintBtn label={`Print ${rows.length} cards`} />}
    >
      <div className="print:hidden">
        <Card>
          <SearchBar value={q} onChange={setQ} placeholder="Search student…">
            <FilterSelect
              value={type}
              onChange={(x) => setType(x || TYPES[0])}
              options={TYPES}
              placeholder="Card type"
            />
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
        </Card>
      </div>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No students match</p>
      ) : (
        <div
          data-no-pad
          className={
            type === "Gate Pass Card"
              ? "grid gap-4 print:block print:space-y-4"
              : "grid gap-6 lg:grid-cols-2 print:grid-cols-2 print:gap-4"
          }
        >
          {rows.map((s) => {
            const photo = s.photo?.dataUrl || s.photo?.url;
            const contact = [s.fatherPhone, s.motherPhone].filter((x) => x && x !== "0").join(", ");
            return type === "Gate Pass Card" ? (
              <GatePass
                key={s.id}
                id={s.id}
                name={fullName(s)}
                cls={`${s.className}-${s.section}`}
                contact={contact}
                validity={validityOf(s.session)}
                photo={photo}
              />
            ) : (
              <IdCardPair
                key={s.id}
                validity={validityOf(s.session)}
                terms={STUDENT_TERMS}
                p={{
                  id: s.id,
                  name: fullName(s),
                  photo,
                  badge: type,
                  rows: [
                    ["Guardian", s.fatherName || s.motherName],
                    ["Class", s.className],
                    ["Section", s.section],
                    ["Session", s.session],
                    ["Campus", campus(s.branchId, s.buildingId)],
                  ],
                }}
              />
            );
          })}
        </div>
      )}
    </StudentsPage>
  );
}
