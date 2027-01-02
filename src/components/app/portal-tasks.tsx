import { usePortalStudent } from "./context";
import { Empty, ListCard, PortalPage, dmy } from "./portal-ui";
import type { TaskKind } from "@/lib/academic-store";
import { useMyCoursework } from "@/lib/academic-tasks-client";

/** Shared list for Class Work / Homework / Class Test — teacher-entered tasks for the student's class. */
export function TaskList({
  kind,
  title,
  fallback,
}: {
  kind: TaskKind;
  title: string;
  fallback?: { subject: string; title: string; due: string; done: boolean }[];
}) {
  const s = usePortalStudent();
  const all = useMyCoursework();
  const tasks = (all ?? [])
    .filter((t) => t.kind === kind && t.className === s.className && t.section === s.section)
    .sort((x, y) => y.date.localeCompare(x.date));
  return (
    <PortalPage title={title} subtitle={`${s.className} · Section ${s.section}`}>
      {!all ? null : tasks.length ? (
        <ListCard>
          {tasks.map((t) => {
            const m = t.marks[s.id];
            return (
              <div key={t.id} className="py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-brand">{t.subject}</span>
                  <span className="text-[11px] text-muted-foreground">{dmy(t.date)}</span>
                </div>
                <p className="mt-1 font-medium">{t.title}</p>
                {t.details && <p className="mt-0.5 text-sm text-muted-foreground">{t.details}</p>}
                {kind !== "Home Work" && m !== undefined && (
                  <p className="mt-1 text-xs font-semibold text-primary">
                    Marks: {m}/{t.fullMarks}
                  </p>
                )}
              </div>
            );
          })}
        </ListCard>
      ) : fallback?.length ? (
        <ListCard>
          {fallback.map((h) => (
            <div key={h.title} className="flex items-start justify-between gap-3 py-3.5">
              <div>
                <p className="text-xs font-semibold text-brand">{h.subject}</p>
                <p className="mt-1 font-medium">{h.title}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${h.done ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}
              >
                {h.done ? "Done" : `Due ${h.due}`}
              </span>
            </div>
          ))}
        </ListCard>
      ) : (
        <Empty text={`No ${title.toLowerCase()} yet`} />
      )}
    </PortalPage>
  );
}
