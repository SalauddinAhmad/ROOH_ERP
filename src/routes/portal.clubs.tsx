import { createFileRoute } from "@tanstack/react-router";
import { Award } from "lucide-react";
import { usePortalStudent } from "@/components/app/context";
import { PortalPage, dmy } from "@/components/app/portal-ui";
import { useSpr } from "@/lib/spr-store";

export const Route = createFileRoute("/portal/clubs")({
  head: () => ({ meta: [{ title: "ECA & Clubs — ROOH Student Portal" }, { name: "description", content: "Clubs and extra-curricular activities." }] }),
  component: Clubs,
});

function Clubs() {
  const s = usePortalStudent();
  const { clubs, members } = useSpr((x) => ({ clubs: x.clubs, members: x.members }));
  return (
    <PortalPage title="ECA & Clubs" subtitle="Clubs offered this session">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {clubs.map((c) => {
          const m = members.find((x) => x.clubId === c.id && x.studentId === s.id && x.active);
          return (
            <div key={c.id} className={`rounded-3xl border p-4 shadow-soft ${m ? "border-brand bg-brand-soft" : "bg-card"}`}>
              <span className="grid size-11 place-items-center rounded-2xl bg-secondary"><Award className="size-5 text-primary" /></span>
              <p className="mt-3 text-sm font-semibold">{c.name}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{m ? `Member since ${dmy(m.since)}` : "Not enrolled"}</p>
            </div>
          );
        })}
      </div>
    </PortalPage>
  );
}
