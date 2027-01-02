import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Clock, Pencil, Trash2 } from "lucide-react";
import { Card, PageHeader } from "@/components/app/ui";
import {
  Field,
  ServerState,
  SettingsGate,
  Table,
  report,
  sBtn,
  sInput,
} from "@/components/app/settings-ui";
import {
  activeSessionName,
  refreshSettings,
  settingsApi,
  useServerSettings,
} from "@/lib/settings-client";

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
  const { data, failed } = useServerSettings();
  const periods = data?.periods ?? [];
  const active = activeSessionName(data?.sessions);
  const [saving, setSaving] = useState(false);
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
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const err = await settingsApi.savePeriod({
      id: edit ?? undefined,
      name,
      start,
      end,
      // An edited period stays in its own session.
      session: periods.find((p) => p.id === edit)?.session ?? active,
    });
    setSaving(false);
    if (report(err, edit ? "Period updated" : "Period saved")) reset();
  };
  const remove = async (id: string, label: string) => {
    if (!confirm(`Remove ${label}?`)) return;
    report(await settingsApi.remove("period", id), "Period removed");
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Employee Attendance Period"
        subtitle={`Office shifts used for late / early checks · session ${active || "—"}. Saved on the school server; attendance uses each employee’s working hours for now.`}
      />
      {!data && <ServerState failed={failed} onRetry={() => void refreshSettings()} />}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Periods" className="lg:col-span-2">
          <Table
            head={["#", "Period", "Start", "End", "Length", "Session", ""]}
            empty={!!data && !periods.length}
          >
            {periods.map((p, i) => (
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
                    onClick={() => void remove(p.id, p.name)}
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
            <button className={sBtn} disabled={saving || !data}>
              {edit ? "Save changes" : "Submit"}
            </button>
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
