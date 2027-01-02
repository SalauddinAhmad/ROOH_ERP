import { createFileRoute } from "@tanstack/react-router";
import { refreshGuardianExams } from "@/lib/exam-snapshot-client";
import { usePortalStudent } from "@/components/app/context";
import { Empty, ListCard, PortalPage, dmy } from "@/components/app/portal-ui";
import { forGuardian, useCalendarItems } from "@/lib/calendar-store";
import { useExams } from "@/lib/exam-store";

export const Route = createFileRoute("/portal/exams")({
  ssr: false,
  loader: () => refreshGuardianExams(),
  head: () => ({
    meta: [
      { title: "Exam Schedule — ROOH Student Portal" },
      { name: "description", content: "Exam dates and published schedules." },
    ],
  }),
  component: Exams,
});

function Exams() {
  const s = usePortalStudent();
  // False when the exam records could not be read: an empty list then says nothing about schedules.
  const loaded = Route.useLoaderData();
  const dates = useCalendarItems()
    .filter((i) => i.kind === "Exam" && forGuardian(i, s.className))
    .sort((a, b) => a.from.localeCompare(b.from));
  const sched = useExams((x) => x.schedules.filter((e) => e.className === s.className));
  return (
    <PortalPage title="Exam Schedule" subtitle={s.className}>
      {sched.length > 0 && (
        <ListCard>
          {sched.map((e) => (
            <div key={e.id} className="py-3.5">
              <p className="font-medium">{e.title}</p>
              <p className="text-xs text-muted-foreground">
                {e.examType} · Published {dmy(e.addedOn)}
              </p>
            </div>
          ))}
        </ListCard>
      )}
      {dates.length ? (
        <ListCard>
          {dates.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 py-3.5">
              <p className="font-medium">{e.title}</p>
              <p className="shrink-0 text-xs text-muted-foreground">
                {dmy(e.from)}
                {e.to !== e.from && ` – ${dmy(e.to)}`}
              </p>
            </div>
          ))}
        </ListCard>
      ) : (
        loaded && !sched.length && <Empty text="No exam schedule available" />
      )}
    </PortalPage>
  );
}
