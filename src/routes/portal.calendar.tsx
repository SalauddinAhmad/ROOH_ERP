import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";
import { DayList, Legend, MonthGrid, MONTHS } from "@/components/app/calendar-ui";
import { useGuardianCalendar } from "@/lib/calendar-client";
import { iso } from "@/lib/calendar-rules";

export const Route = createFileRoute("/portal/calendar")({
  head: () => ({
    meta: [
      { title: "Academic Calendar — ROOH Student Portal" },
      { name: "description", content: "Holidays, exams, events and tours for the session." },
    ],
  }),
  component: Cal,
});

function Cal() {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [day, setDay] = useState(iso(now));
  // Already limited to this student's class by the server.
  const got = useGuardianCalendar();
  const items = got?.items ?? [];
  const shift = (d: number) =>
    setYm(({ y, m }) => {
      const n = new Date(y, m + d, 1);
      return { y: n.getFullYear(), m: n.getMonth() };
    });
  return (
    <PortalPage title="Academic Calendar" subtitle="Tap a day to see what's on">
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <button
            onClick={() => shift(-1)}
            aria-label="Previous month"
            className="grid size-10 place-items-center rounded-xl hover:bg-muted"
          >
            <ChevronLeft className="size-5 text-primary" />
          </button>
          <p className="font-bold text-primary">
            {MONTHS[ym.m]} {ym.y}
          </p>
          <button
            onClick={() => shift(1)}
            aria-label="Next month"
            className="grid size-10 place-items-center rounded-xl hover:bg-muted"
          >
            <ChevronRight className="size-5 text-primary" />
          </button>
        </div>
        <MonthGrid year={ym.y} month={ym.m} items={items} selected={day} onSelect={setDay} />
        <div className="mt-4 border-t pt-3">
          <Legend />
        </div>
      </Card>
      <Card>
        <DayList day={day} items={items} empty={got ? undefined : "Loading…"} />
      </Card>
    </PortalPage>
  );
}
