import { createFileRoute } from "@tanstack/react-router";
import { usePortalStudent } from "@/components/app/context";
import { Empty, ListCard, PortalPage, dmy } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";
import { useGuardianSpr } from "@/lib/spr-client";

export const Route = createFileRoute("/portal/hifz")({
  head: () => ({
    meta: [
      { title: "Hifz & Arabic — ROOH Student Portal" },
      { name: "description", content: "Halaqa, targets and daily Hifz / Arabic progress." },
    ],
  }),
  component: Hifz,
});

function Hifz() {
  const s = usePortalStudent();
  // The server returns only this student's halaqas, targets and progress (guardian cookie).
  const got = useGuardianSpr();
  const targets = got?.targets ?? [];
  const daily = got?.daily ?? [];
  const mine = (got?.halaqas ?? []).filter((h) => h.students.includes(s.id));
  return (
    <PortalPage title="Hifz & Arabic" subtitle="Progress from the halaqa">
      {got && !mine.length && <Empty text="Not assigned to a Hifz or Arabic halaqa yet" />}
      {mine.map((h) => {
        const t = targets.filter((x) => x.halaqaId === h.id && x.studentId === s.id);
        const logs = daily
          .filter((d) => d.halaqaId === h.id && d.rows[s.id])
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 10);
        return (
          <div key={h.id} className="space-y-3">
            <Card title={`${h.program} · Halaqa ${h.number}`}>
              <p className="text-sm text-muted-foreground">Room {h.room}</p>
              {t.map((x) => (
                <p key={x.period} className="mt-2 text-sm">
                  <span className="font-semibold">{x.period}:</span> {x.target}
                </p>
              ))}
            </Card>
            {logs.length ? (
              <ListCard>
                {logs.map((d) => {
                  const r = d.rows[s.id]!;
                  return (
                    <div key={d.date} className="py-3 text-sm">
                      <p className="text-xs font-semibold text-brand">{dmy(d.date)}</p>
                      <p>
                        Daily: {r.daily || "—"} · Previous: {r.previous || "—"}
                      </p>
                      {r.note && <p className="text-muted-foreground">{r.note}</p>}
                    </div>
                  );
                })}
              </ListCard>
            ) : (
              <Empty text="No daily progress recorded yet" />
            )}
          </div>
        );
      })}
    </PortalPage>
  );
}
