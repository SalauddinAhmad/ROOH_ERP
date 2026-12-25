import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Search } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import { CollectPanel, FeesPage } from "@/components/app/fees-ui";
import { FilterSelect, inputCls } from "@/components/app/forms";
import { SESSIONS, CURRENT_SESSION, fullName, useStudents } from "@/lib/student-store";

export const Route = createFileRoute("/staff/fees/quick")({
  head: () => ({
    meta: [{ title: "Quick Collection — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: QuickPage,
});

function QuickPage() {
  const [session, setSession] = useState<string>(CURRENT_SESSION);
  const [q, setQ] = useState("");
  const all = useStudents((s) =>
    s.students.filter((x) => x.status === "Active" && (!session || x.session === session)),
  );
  const t = q.trim().toLowerCase();
  const exact = all.find((s) => s.id.toLowerCase() === t);
  const hits =
    t && !exact
      ? all
          .filter((s) => s.id.toLowerCase().includes(t) || fullName(s).toLowerCase().includes(t))
          .slice(0, 6)
      : [];
  return (
    <FeesPage
      title="Quick Collection"
      subtitle="Type a student ID at the counter — all dues are filled in for you."
    >
      <Card>
        <div className="flex flex-col gap-2 sm:flex-row">
          <FilterSelect
            value={session}
            onChange={setSession}
            options={SESSIONS}
            placeholder="All sessions"
          />
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              maxLength={40}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Student ID, e.g. RIS-2026-001"
              className={`${inputCls} h-14 pl-9 text-lg font-semibold`}
            />
          </div>
        </div>
        {hits.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {hits.map((s) => (
              <button
                key={s.id}
                onClick={() => setQ(s.id)}
                className="rounded-full border px-3 py-1.5 text-sm hover:border-brand hover:bg-brand-soft"
              >
                {s.id} · {fullName(s)}
              </button>
            ))}
          </div>
        )}
        {t && !exact && !hits.length && (
          <p className="mt-3 text-sm text-muted-foreground">No student found in this session.</p>
        )}
      </Card>
      {exact && (
        <Card
          title={fullName(exact)}
          action={
            <div className="flex gap-2">
              <Pill tone="info">{exact.id}</Pill>
              <Pill>
                {exact.className}-{exact.section}
              </Pill>
            </div>
          }
        >
          <CollectPanel key={exact.id} student={exact} onDone={() => setQ("")} />
        </Card>
      )}
    </FeesPage>
  );
}
