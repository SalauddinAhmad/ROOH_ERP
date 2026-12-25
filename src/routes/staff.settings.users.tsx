import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { KeyRound, Pencil, Trash2, UserCheck, Users } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "@/components/app/ui";
import { Field, SettingsGate, Table, report, sBtn, sInput } from "@/components/app/settings-ui";
import { ROLE_LABEL, useHR } from "@/lib/hr-store";
import { settings, useSettings } from "@/lib/settings-store";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/staff/settings/users")({
  head: () => ({
    meta: [
      { title: "User Settings — ROOH ERP" },
      {
        name: "description",
        content: "Manage ROOH employee login accounts, access and password resets.",
      },
      { property: "og:title", content: "User Settings — ROOH ERP" },
      {
        property: "og:description",
        content: "Employee accounts and access management for ROOH School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <SettingsGate>
      <Page />
    </SettingsGate>
  ),
});

const ROLES = Object.values(ROLE_LABEL);

function Page() {
  const users = useSettings((s) => s.users);
  const employees = useHR((s) => s.employees);
  const [edit, setEdit] = useState<string | null>(null);
  const [empId, setEmpId] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState(ROLE_LABEL.teacher);
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState("");
  const [q, setQ] = useState("");
  const free = employees.filter((e) => !users.some((u) => u.empId === e.id));
  const reset = () => {
    setEdit(null);
    setEmpId("");
    setUsername("");
    setPw("");
    setRole(ROLE_LABEL.teacher);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const id = edit ?? empId;
    if (!id) {
      report("Choose an employee", "");
      return;
    }
    setBusy(true);
    try {
      const active = edit ? (users.find((u) => u.empId === edit)?.active ?? false) : true;
      if (
        report(
          await settings.saveUser({ empId: id, username, role, active }, pw, !edit),
          edit ? "Login updated" : "Login created",
        )
      )
        reset();
    } finally {
      setBusy(false);
    }
  };
  const name = (id: string) => employees.find((e) => e.id === id)?.name ?? "Unknown";
  const list = users.filter((u) =>
    `${u.empId} ${u.username} ${name(u.empId)}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="space-y-5">
      <PageHeader
        title="User Settings"
        subtitle="Login accounts for employees (one per Employee ID)"
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="Logins" value={String(users.length)} tone="brand" />
        <StatCard
          icon={UserCheck}
          label="Active"
          value={String(users.filter((u) => u.active).length)}
          tone="success"
        />
        <StatCard icon={KeyRound} label="Without login" value={String(free.length)} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          title="User accounts"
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
          <Table
            head={["Employee ID", "Name", "Username", "Role", "Status", ""]}
            empty={!list.length}
          >
            {list.map((u) => (
              <tr key={u.empId}>
                <td className="py-3 pr-3 font-mono text-xs">{u.empId}</td>
                <td className="pr-3 font-medium">{name(u.empId)}</td>
                <td className="pr-3">{u.username}</td>
                <td className="pr-3">
                  <Pill tone="info">
                    {ROLE_LABEL[employees.find((e) => e.id === u.empId)?.role ?? "staff"]}
                  </Pill>
                </td>
                <td className="pr-3">
                  <Button
                    variant="ghost"
                    disabled={u.empId === "EMP-000"}
                    aria-label={`${u.active ? "Disable" : "Enable"} ${u.empId}`}
                    onClick={() => report(settings.toggleUser(u.empId), "Account status updated")}
                  >
                    {u.active ? (
                      <Pill tone="success">Active</Pill>
                    ) : (
                      <Pill tone="danger">Disabled</Pill>
                    )}
                  </Button>
                </td>
                <td className="whitespace-nowrap text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setEdit(u.empId);
                      setUsername(u.username);
                      setRole(ROLE_LABEL[employees.find((e) => e.id === u.empId)?.role ?? "staff"]);
                      setPw("");
                    }}
                    className="rounded-full"
                    aria-label={`Edit ${u.empId}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  {u.empId !== "EMP-000" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        confirm(`Delete login for ${u.empId}?`) &&
                        report(settings.removeUser(u.empId), "Login removed")
                      }
                      className="rounded-full text-destructive"
                      aria-label={`Delete ${u.empId}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title={edit ? `Edit ${edit}` : "Add user"}>
          <form onSubmit={submit} className="space-y-3">
            {!edit && (
              <Field label="Employee">
                <select className={sInput} value={empId} onChange={(e) => setEmpId(e.target.value)}>
                  <option value="">Choose employee</option>
                  {free.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.id} — {e.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Username">
              <input
                className={sInput}
                maxLength={30}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="off"
              />
            </Field>
            <Field label="Role">
              <select className={sInput} value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label={edit ? "New password (optional)" : "Password (min 8)"}>
              <input
                type="password"
                aria-label={edit ? "New password" : "New user password"}
                className={sInput}
                maxLength={64}
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <Button type="submit" disabled={busy} className={sBtn}>
              {busy ? "Saving…" : edit ? "Save changes" : "Create login"}
            </Button>
            {edit && (
              <Button
                type="button"
                variant="ghost"
                onClick={reset}
                className="w-full text-sm text-muted-foreground"
              >
                Cancel
              </Button>
            )}
          </form>
        </Card>
      </div>
    </div>
  );
}
