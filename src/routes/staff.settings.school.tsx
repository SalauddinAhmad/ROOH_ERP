import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Pencil, School as SchoolIcon, Trash2 } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "@/components/app/ui";
import {
  Field,
  ServerState,
  SettingsGate,
  Table,
  report,
  sBtn,
  sInput,
} from "@/components/app/settings-ui";
import { refreshSettings, settingsApi, useServerSettings } from "@/lib/settings-client";
import type { School } from "@/lib/settings-rules";

export const Route = createFileRoute("/staff/settings/school")({
  head: () => ({
    meta: [{ title: "School — Settings — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <SettingsGate>
      <Page />
    </SettingsGate>
  ),
});

const blank = {
  name: "",
  type: "Primary School",
  phone: "",
  email: "",
  address: "",
  active: true,
};

function Page() {
  const { data, failed } = useServerSettings();
  const schools = data?.schools ?? [];
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState<Omit<School, "id"> & { id?: string }>(blank);
  const [q, setQ] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const err = await settingsApi.saveSchool(f);
    setSaving(false);
    if (report(err, f.id ? "School updated" : "School added")) setF(blank);
  };
  const remove = async (s: School) => {
    if (!confirm(`Remove ${s.name}?`)) return;
    report(await settingsApi.remove("school", s.id), "School removed");
  };
  const list = schools.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-5">
      <PageHeader title="School" subtitle="Schools / wings run under ROOH" />
      {!data && <ServerState failed={failed} onRetry={() => void refreshSettings()} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard
          icon={SchoolIcon}
          label="Schools"
          value={data ? String(schools.length) : "—"}
          tone="brand"
        />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          title="School list"
          className="lg:col-span-2"
          action={
            <input
              className={`${sInput} h-9 w-44`}
              placeholder="Search…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          }
        >
          <Table head={["ID", "School", "Type", "Contact", ""]} empty={!!data && !list.length}>
            {list.map((s) => (
              <tr key={s.id}>
                <td className="py-3 pr-3 font-mono text-xs">{s.id}</td>
                <td className="pr-3">
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-muted-foreground">{s.address}</p>
                </td>
                <td className="pr-3">
                  <Pill tone="info">{s.type}</Pill>
                </td>
                <td className="pr-3 text-xs text-muted-foreground">
                  {s.phone || "—"}
                  <br />
                  {s.email}
                </td>
                <td className="whitespace-nowrap text-right">
                  <button
                    onClick={() => setF(s)}
                    className="rounded-full p-2 hover:bg-muted"
                    aria-label={`Edit ${s.name}`}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    onClick={() => void remove(s)}
                    className="rounded-full p-2 text-destructive hover:bg-destructive/10"
                    aria-label={`Remove ${s.name}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title={f.id ? "Edit school" : "Add school"}>
          <form onSubmit={submit} className="space-y-3">
            <Field label="School name">
              <input
                className={sInput}
                maxLength={100}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            </Field>
            <Field label="School type">
              <select
                className={sInput}
                value={f.type}
                onChange={(e) => setF({ ...f, type: e.target.value })}
              >
                <option>Early Years</option>
                <option>Primary School</option>
                <option>Secondary School</option>
              </select>
            </Field>
            <Field label="Phone">
              <input
                className={sInput}
                maxLength={20}
                value={f.phone}
                onChange={(e) => setF({ ...f, phone: e.target.value })}
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                className={sInput}
                maxLength={120}
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
              />
            </Field>
            <Field label="Address">
              <input
                className={sInput}
                maxLength={160}
                value={f.address}
                onChange={(e) => setF({ ...f, address: e.target.value })}
              />
            </Field>
            <button className={sBtn} disabled={saving || !data}>
              {f.id ? "Save changes" : "Add school"}
            </button>
            {f.id && (
              <button
                type="button"
                onClick={() => setF(blank)}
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
