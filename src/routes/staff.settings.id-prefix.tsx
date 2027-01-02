import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Hash, Pencil, Trash2 } from "lucide-react";
import { Card, PageHeader, Pill } from "@/components/app/ui";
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
import type { IdPrefix } from "@/lib/settings-rules";

export const Route = createFileRoute("/staff/settings/id-prefix")({
  head: () => ({
    meta: [{ title: "User Id Prefix — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <SettingsGate>
      <Page />
    </SettingsGate>
  ),
});

function Page() {
  const { data, failed } = useServerSettings();
  const prefixes = data?.prefixes ?? [];
  const active = activeSessionName(data?.sessions);
  const [saving, setSaving] = useState(false);
  const [type, setType] = useState<IdPrefix["type"]>("Student");
  const [prefix, setPrefix] = useState("");
  const [edit, setEdit] = useState<string | null>(null);
  const reset = () => {
    setEdit(null);
    setPrefix("");
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const err = await settingsApi.savePrefix({
      id: edit ?? undefined,
      type,
      prefix,
      // An edited prefix stays in its own session.
      session: prefixes.find((p) => p.id === edit)?.session ?? active,
    });
    setSaving(false);
    if (report(err, edit ? "Prefix updated" : "Prefix saved")) reset();
  };
  const remove = async (id: string) => {
    if (!confirm("Remove this prefix?")) return;
    report(await settingsApi.remove("prefix", id), "Prefix removed");
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="User Id Prefix"
        subtitle={`How new Student and Employee IDs start · session ${active || "—"}. Saved on the school server; new IDs do not use it yet.`}
      />
      {!data && <ServerState failed={failed} onRetry={() => void refreshSettings()} />}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Prefixes" className="lg:col-span-2">
          <Table
            head={["Type", "Prefix", "Example", "Session", ""]}
            empty={!!data && !prefixes.length}
          >
            {prefixes.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3">
                  <Pill tone={p.type === "Student" ? "brand" : "info"}>{p.type}</Pill>
                </td>
                <td className="pr-3 font-mono font-semibold">{p.prefix}</td>
                <td className="pr-3 font-mono text-xs text-muted-foreground">{p.prefix}001</td>
                <td className="pr-3">{p.session}</td>
                <td className="whitespace-nowrap text-right">
                  <button
                    onClick={() => {
                      setEdit(p.id);
                      setType(p.type);
                      setPrefix(p.prefix);
                    }}
                    className="rounded-full p-2 hover:bg-muted"
                    aria-label="Edit"
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    onClick={() => void remove(p.id)}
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
        <Card title={edit ? "Edit prefix" : "Add prefix"}>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Type">
              <select
                className={sInput}
                value={type}
                onChange={(e) => setType(e.target.value as IdPrefix["type"])}
              >
                <option>Student</option>
                <option>Employee</option>
              </select>
            </Field>
            <Field label="Prefix">
              <input
                className={`${sInput} font-mono uppercase`}
                maxLength={15}
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="RIS-2027-"
              />
            </Field>
            {prefix && (
              <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-xs">
                <Hash className="size-3.5" /> Next ID looks like{" "}
                <b className="font-mono">{prefix.toUpperCase()}001</b>
              </p>
            )}
            <button className={sBtn} disabled={saving || !data}>
              {edit ? "Save changes" : "Add prefix"}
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
            <p className="text-xs text-muted-foreground">
              Existing IDs never change — a Student ID stays the same for life.
            </p>
          </form>
        </Card>
      </div>
    </div>
  );
}
