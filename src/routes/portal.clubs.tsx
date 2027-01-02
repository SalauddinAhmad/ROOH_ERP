import { createFileRoute } from "@tanstack/react-router";
import { Award } from "lucide-react";
import { usePortalStudent } from "@/components/app/context";
import { PortalPage, dmy } from "@/components/app/portal-ui";
import { useGuardianSpr } from "@/lib/spr-client";

export const Route = createFileRoute("/portal/clubs")({
  head: () => ({
    meta: [
      { title: "ECA & Clubs — ROOH Student Portal" },
      { name: "description", content: "Clubs and extra-curricular activities." },
    ],
  }),
  component: Clubs,
});

function Clubs() {
  const s = usePortalStudent();
  // Own memberships of the current session only (guardian cookie); all clubs on offer.
  const got = useGuardianSpr();
  const clubs = got?.clubs ?? [];
  const members = got?.members ?? [];
  const mine = members.filter((x) => x.studentId === s.id && x.active).length;
  // Member clubs first, then the rest on offer.
  const sorted = [...clubs].sort(
    (a, b) =>
      Number(members.some((x) => x.clubId === b.id && x.studentId === s.id && x.active)) -
      Number(members.some((x) => x.clubId === a.id && x.studentId === s.id && x.active)),
  );
  return (
    <PortalPage
      title="ECA & Clubs"
      subtitle={
        !got
          ? ""
          : mine
            ? `Member of ${mine} club${mine > 1 ? "s" : ""}`
            : "Not a member of any club yet"
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {sorted.map((c) => {
          const m = members.find((x) => x.clubId === c.id && x.studentId === s.id && x.active);
          return (
            <div
              key={c.id}
              className={`rounded-3xl border p-4 shadow-soft ${m ? "border-brand bg-brand-soft" : "bg-card"}`}
            >
              <span className="grid size-11 place-items-center rounded-2xl bg-secondary">
                <Award className="size-5 text-primary" />
              </span>
              <p className="mt-3 text-sm font-semibold">{c.name}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {m ? `Member since ${dmy(m.since)}` : "Not enrolled"}
              </p>
            </div>
          );
        })}
      </div>
    </PortalPage>
  );
}
