import { createFileRoute } from "@tanstack/react-router";
import { usePortalStudent } from "@/components/app/context";
import { Empty, ListCard, PortalPage } from "@/components/app/portal-ui";
import { useGuardianLessons } from "@/lib/academic-class-work-client";

export const Route = createFileRoute("/portal/lessons")({
  head: () => ({
    meta: [
      { title: "Lesson Plans — ROOH Student Portal" },
      { name: "description", content: "Approved lesson plans for the class." },
    ],
  }),
  component: Lessons,
});

function Lessons() {
  const s = usePortalStudent();
  // The server returns only approved plans of this student's class.
  const rows = useGuardianLessons();
  return (
    <PortalPage title="Daily Lessons" subtitle={s.className}>
      {!rows ? null : rows.length ? (
        <ListCard>
          {rows.map((l) => (
            <div key={l.id} className="py-3.5">
              <p className="text-xs font-semibold text-brand">
                {l.subject} · {l.term} · {l.week}
              </p>
              <p className="font-medium">
                {l.chapter}
                {l.topic && ` — ${l.topic}`}
              </p>
              {l.lesson && <p className="mt-0.5 text-sm text-muted-foreground">{l.lesson}</p>}
            </div>
          ))}
        </ListCard>
      ) : (
        <Empty text="No lesson plan for today" />
      )}
    </PortalPage>
  );
}
