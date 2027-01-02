import { createFileRoute } from "@tanstack/react-router";
import { LogOut, UserRound } from "lucide-react";
import { CrudPage, FrontGate, Pill } from "@/components/app/front-ui";
import { report } from "@/components/app/settings-ui";
import { front, useFront, type Draft } from "@/lib/front-client";
import type { Visitor } from "@/lib/front-rules";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/front/visitors")({
  head: () => ({
    meta: [{ title: "Visitors Book — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <FrontGate>
      <Page />
    </FrontGate>
  ),
});

const now = () => new Date().toTimeString().slice(0, 5);

function Page() {
  const visitors = useFront((s) => s.visitors);
  const rows = visitors ?? [];
  const t = today();
  return (
    <CrudPage<Visitor>
      title="Visitors Book"
      subtitle="Sign visitors in and out of the school"
      icon={UserRound}
      noun="Visitor"
      rows={visitors}
      stats={[
        { label: "Today", value: String(rows.filter((r) => r.date === t).length), tone: "brand" },
        {
          label: "Inside now",
          value: String(rows.filter((r) => r.date === t && !r.outTime).length),
          tone: "danger",
        },
        { label: "All visits", value: String(rows.length) },
      ]}
      blank={() => ({
        date: today(),
        name: "",
        purpose: "",
        mobile: "",
        meet: "",
        inTime: now(),
        outTime: "",
      })}
      fields={[
        { key: "date", label: "Date", kind: "date", required: true },
        { key: "name", label: "Name", kind: "text", required: true, max: 80 },
        { key: "purpose", label: "Purpose", kind: "text", required: true, max: 160 },
        { key: "mobile", label: "Mobile Number", kind: "tel", required: true },
        { key: "meet", label: "Meeting with", kind: "text", max: 80 },
        { key: "inTime", label: "In Time", kind: "time", required: true },
        { key: "outTime", label: "Out Time (leave empty if still inside)", kind: "time" },
      ]}
      cols={[
        { label: "Date", cell: (r) => r.date },
        {
          label: "Name",
          cell: (r) => (
            <>
              <p className="font-medium">{r.name}</p>
              <p className="text-xs text-muted-foreground">{r.purpose}</p>
            </>
          ),
        },
        { label: "Phone", cell: (r) => r.mobile },
        { label: "In", cell: (r) => <span className="font-mono">{r.inTime}</span> },
        {
          label: "Out",
          cell: (r) =>
            r.outTime ? (
              <span className="font-mono">{r.outTime}</span>
            ) : (
              <Pill tone="danger">Inside</Pill>
            ),
        },
      ]}
      rowActions={(r) =>
        !r.outTime ? (
          <button
            onClick={() =>
              void front.checkOut(r.id, now()).then((err) => report(err, `${r.name} checked out`))
            }
            className="rounded-full p-2 text-brand hover:bg-brand-soft"
            aria-label={`Check out ${r.name}`}
          >
            <LogOut className="size-4" />
          </button>
        ) : null
      }
      search={(r) => `${r.name} ${r.mobile} ${r.purpose} ${r.meet}`}
      save={(d) => front.saveVisitor(d as Draft<Visitor>)}
      remove={(id) => front.remove("visitors", id)}
    />
  );
}
