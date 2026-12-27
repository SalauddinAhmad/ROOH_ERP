import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Clock, Pencil, Trash2 } from "lucide-react";
import { Card, PageHeader } from "@/components/app/ui";
import { Field, SettingsGate, Table, report, sBtn, sInput } from "@/components/app/settings-ui";
import { activeSessionName, settings, useSettings } from "@/lib/settings-store";

export const Route = createFileRoute("/staff/settings/attendance-period")({
  head: () => ({
    meta: [
      { title: "Employee Attendance Period — ROOH ERP" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <SettingsGate>
      <Page />
    </SettingsGate>
  ),
});

const hours = (a: string, b: string) => {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const d = m(b) - m(a);
  return `${Math.floor(d / 60)}h ${d % 60}m`;
};

function Page() {
  const st = useSettings((s) => s);
  const [name, setName] = useState("");
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("16:00");
  const [edit, setEdit] = useState<string | null>(null);
  const reset = () => {
    setEdit(null);
    setName("");
    setStart("08:00");
    setEnd("16:00");
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (
      report(
        settings.savePeriod(name, start, end, edit ?? undefined),
        edit ? "Period updated" : "Period saved",
      )
    )
      reset();
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Employee Attendance Period"
        subtitle={`Office shifts used for late / early checks · session ${activeSessionName(st)}. Saved for the school server; attendance uses each employee’s working hours for now.`}
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Periods" className="lg:col-span-2">
          <Table
            head={["#", "Period", "Start", "End", "Length", "Session", ""]}
            empty={!st.periods.length}
          >
            {st.periods.map((p, i) => (
              <tr key={p.id}>
                <td className="py-3 pr-3 text-muted-foreground">{i + 1}</td>
                <td className="pr-3 font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-4 text-brand" />
                    {p.name}
                  </span>
                </td>
                <td className="pr-3 font-mono">{p.start}</td>
                <td className="pr-3 font-mono">{p.end}</td>
                <td className="pr-3 text-muted-foreground">{hours(p.start, p.end)}</td>
                <td className="pr-3">{p.session}</td>
                <td className="whitespace-nowrap text-right">
                  <button
                    onClick={() => {
                      setEdit(p.id);
                      setName(p.name);
                      setStart(p.start);
                      setEnd(p.end);
                    }}
                    className="rounded-full p-2 hover:bg-muted"
                    aria-label={`Edit ${p.name}`}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    onClick={() => confirm(`Remove ${p.name}?`) && settings.removePeriod(p.id)}
                    className="rounded-full p-2 text-destructive hover:bg-destructive/10"
                    aria-label="Remove"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title={edit ? "Edit period" : "Add period"}>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Period name">
              <input
                className={sInput}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ramadan shift"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time">
                <input
                  type="time"
                  className={sInput}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </Field>
              <Field label="End time">
                <input
                  type="time"
                  className={sInput}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </Field>
            </div>
            <button className={sBtn}>{edit ? "Save changes" : "Submit"}</button>
            {edit && (
              <button
                type="button"
                onClick={reset}
                className="w-full text-sm text-muted-foreground"
              >
                Cancel
              </button>
            )}
          </form>
        </Card>
      </div>
    </div>
  );
}
