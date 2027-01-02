import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { CalendarCheck, Pencil, Trash2 } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "@/components/app/ui";
import { DateField } from "@/components/app/DateField";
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
import type { Session } from "@/lib/settings-rules";
import { CURRENT_SESSION } from "@/lib/student-store";

export const Route = createFileRoute("/staff/settings/session")({
  head: () => ({
    meta: [{ title: "Session Settings — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <SettingsGate>
      <Page />
    </SettingsGate>
  ),
});

function Page() {
  const { data, failed } = useServerSettings();
  const sessions = data?.sessions ?? [];
  const active = sessions.find((s) => s.active);
  const [picked, setPick] = useState("");
  const pick = picked || active?.id || sessions[0]?.id || "";
  const [saving, setSaving] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [edit, setEdit] = useState<string | null>(null);
  const reset = () => {
    setEdit(null);
    setStart("");
    setEnd("");
  };
  const change = async (e: FormEvent) => {
    e.preventDefault();
    const s = sessions.find((x) => x.id === pick);
    if (!s || s.active) return;
    if (
      !confirm(
        `Save ${s.name} as the active session? Other pages keep using ${CURRENT_SESSION} for now.`,
      )
    )
      return;
    setSaving(true);
    const err = await settingsApi.saveSession({ ...s, active: true });
    setSaving(false);
    report(err, `Active session: ${s.name}`);
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const err = await settingsApi.saveSession({
      id: edit ?? undefined,
      start,
      end,
      active: sessions.find((x) => x.id === edit)?.active ?? false,
    });
    setSaving(false);
    if (report(err, edit ? "Session updated" : "Session added")) reset();
  };
  const remove = async (s: Session) => {
    if (!confirm(`Remove ${s.name}?`)) return;
    report(await settingsApi.remove("session", s.id), "Session removed");
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Session Settings"
        subtitle={`Academic years and the one active session. Other pages keep using ${CURRENT_SESSION} for now.`}
      />
      {!data && <ServerState failed={failed} onRetry={() => void refreshSettings()} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard
          icon={CalendarCheck}
          label="Active session"
          value={data ? activeSessionName(sessions) || "Not set" : "—"}
          tone="brand"
        />
        <StatCard
          icon={CalendarCheck}
          label="Sessions"
          value={data ? String(sessions.length) : "—"}
        />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="All sessions" className="lg:col-span-2">
          <Table
            head={["#", "Session", "Start", "End", "Status", ""]}
            empty={!!data && !sessions.length}
          >
            {sessions.map((s, i) => (
              <tr key={s.id}>
                <td className="py-3 pr-3 text-muted-foreground">{i + 1}</td>
                <td className="pr-3 font-medium">{s.name}</td>
                <td className="pr-3">{s.start}</td>
                <td className="pr-3">{s.end}</td>
                <td>{s.active ? <Pill tone="success">Active</Pill> : <Pill>Inactive</Pill>}</td>
                <td className="whitespace-nowrap text-right">
                  <button
                    onClick={() => {
                      setEdit(s.id);
                      setStart(s.start);
                      setEnd(s.end);
                    }}
                    className="rounded-full p-2 hover:bg-muted"
                    aria-label={`Edit ${s.name}`}
                  >
                    <Pencil className="size-4" />
                  </button>
                  {!s.active && (
                    <button
                      onClick={() => void remove(s)}
                      className="rounded-full p-2 text-destructive hover:bg-destructive/10"
                      aria-label={`Remove ${s.name}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </Card>
        <div className="space-y-5">
          <Card title="Change active session">
            <form onSubmit={change} className="space-y-3">
              <Field label="Active session">
                <select className={sInput} value={pick} onChange={(e) => setPick(e.target.value)}>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <button className={sBtn} disabled={saving || !sessions.length}>
                Change Active Session
              </button>
            </form>
          </Card>
          <Card title={edit ? "Edit session" : "Add session"}>
            <form onSubmit={add} className="space-y-3">
              <DateField label="Start date" value={start} onChange={setStart} />
              <DateField label="End date" value={end} onChange={setEnd} min={start || undefined} />
              <button className={sBtn} disabled={saving || !data}>
                {edit ? "Save changes" : "Add session"}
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
    </div>
  );
}
