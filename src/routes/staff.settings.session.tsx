import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { CalendarCheck } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "@/components/app/ui";
import { DateField } from "@/components/app/DateField";
import { Field, SettingsGate, Table, report, sBtn, sInput } from "@/components/app/settings-ui";
import { activeSessionName, settings, useSettings } from "@/lib/settings-store";

export const Route = createFileRoute("/staff/settings/session")({
  head: () => ({ meta: [{ title: "Session Settings — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <SettingsGate><Page /></SettingsGate>,
});

function Page() {
  const st = useSettings((s) => s);
  const [pick, setPick] = useState(st.activeSession);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const change = (e: FormEvent) => {
    e.preventDefault();
    const name = st.sessions.find((x) => x.id === pick)?.name;
    if (pick === st.activeSession) return;
    if (confirm(`Make ${name} the active session? New records will use it.`)) { settings.setActive(pick); report(null, `Active session: ${name}`); }
  };
  const add = (e: FormEvent) => { e.preventDefault(); if (report(settings.addSession(start, end), "Session added")) { setStart(""); setEnd(""); } };
  return (
    <div className="space-y-5">
      <PageHeader title="Session Settings" subtitle="Academic years and the one active session" />
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard icon={CalendarCheck} label="Active session" value={activeSessionName(st)} tone="brand" />
        <StatCard icon={CalendarCheck} label="Sessions" value={String(st.sessions.length)} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="All sessions" className="lg:col-span-2">
          <Table head={["#", "Session", "Start", "End", "Status"]}>
            {st.sessions.map((s, i) => (
              <tr key={s.id}>
                <td className="py-3 pr-3 text-muted-foreground">{i + 1}</td>
                <td className="pr-3 font-medium">{s.name}</td>
                <td className="pr-3">{s.start}</td><td className="pr-3">{s.end}</td>
                <td>{s.id === st.activeSession ? <Pill tone="success">Active</Pill> : <Pill>Inactive</Pill>}</td>
              </tr>
            ))}
          </Table>
        </Card>
        <div className="space-y-5">
          <Card title="Change active session">
            <form onSubmit={change} className="space-y-3">
              <Field label="Active session"><select className={sInput} value={pick} onChange={(e) => setPick(e.target.value)}>{st.sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              <button className={sBtn}>Change Active Session</button>
            </form>
          </Card>
          <Card title="Add session">
            <form onSubmit={add} className="space-y-3">
              <DateField label="Start date" value={start} onChange={setStart} />
              <DateField label="End date" value={end} onChange={setEnd} min={start || undefined} />
              <button className={sBtn}>Add session</button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
