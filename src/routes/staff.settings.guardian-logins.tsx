import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, MessageSquareText, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Pill, StatCard } from "@/components/app/ui";
import { Field, SettingsGate, Table, sBtn, sInput } from "@/components/app/settings-ui";
import { useEmployeeCtx } from "@/components/app/context";
import { StudentIdLink } from "@/components/app/StudentId";
import {
  MIN_PASSWORD,
  guardians,
  refreshGuardianDeletes,
  refreshGuardians,
  useGuardians,
} from "@/lib/guardian-store";
import { fullName, useStudents } from "@/lib/student-store";
import { getSmsSettingsFn } from "@/lib/sms-otp.functions";

export const Route = createFileRoute("/staff/settings/guardian-logins")({
  head: () => ({
    meta: [{ title: "Guardian App Logins — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <SettingsGate>
      <Page />
    </SettingsGate>
  ),
});

function Page() {
  const me = useEmployeeCtx();
  const logins = useGuardians((g) => g.logins);
  const requests = useGuardians((g) => g.deleteRequests);
  const studs = useStudents((s) => s.students.filter((x) => x.status === "Active"));
  // null while loading; the SMS code state comes from the server.
  const [codesOn, setCodesOn] = useState<boolean | null>(null);
  const [sid, setSid] = useState("");
  const [pw, setPw] = useState("");
  const [q, setQ] = useState("");
  const decideDone = (err: string | null) => {
    if (err) toast.error(err);
    else toast.success("Saved");
  };
  useEffect(() => {
    void refreshGuardians();
    void refreshGuardianDeletes();
    getSmsSettingsFn()
      .then((r) => setCodesOn(r.settings?.enabled ?? false))
      .catch(() => setCodesOn(null));
  }, []);
  const name = (id: string) => {
    const r = studs.find((s) => s.id === id);
    return r ? fullName(r) : "Unknown";
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sid) return void toast.error("Choose a student");
    const err = await guardians.setPassword(sid, pw, me.id);
    if (err) return void toast.error(err);
    toast.success(`Password set for ${sid}. Give it to the guardian privately.`);
    setPw("");
  };
  const list = studs.filter((s) =>
    `${s.id} ${fullName(s)} ${s.className}`.toLowerCase().includes(q.toLowerCase()),
  );
  const pending = requests.filter((r) => r.status === "Pending");
  return (
    <div className="space-y-5">
      <PageHeader
        title="Guardian App Logins"
        subtitle="Office sets the password at admission; an SMS code confirms the guardian's mobile on first sign-in"
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          icon={KeyRound}
          label="Students with login"
          value={`${logins.filter((l) => l.active).length} / ${studs.length}`}
          tone="brand"
        />
        <StatCard
          icon={Trash2}
          label="Delete requests"
          value={String(pending.length)}
          tone={pending.length ? "danger" : "default"}
        />
        <StatCard
          icon={MessageSquareText}
          label="SMS code"
          value={codesOn === null ? "…" : codesOn ? "On" : "Off"}
          tone={codesOn ? "success" : "default"}
        />
      </div>
      {codesOn === false && (
        <p className="rounded-2xl bg-muted p-3 text-sm text-muted-foreground">
          SMS login codes are off, so guardians sign in with Student ID and password only. Turn them
          on in Fees &amp; SMS Settings.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          title="Students"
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
            head={["Student ID", "Name", "Class", "Login", "Mobile verified", ""]}
            empty={!list.length}
          >
            {list.map((s) => {
              const l = logins.find((x) => x.studentId === s.id);
              return (
                <tr key={s.id}>
                  <td className="py-3 pr-3">
                    <StudentIdLink id={s.id} />
                  </td>
                  <td className="pr-3 font-medium">{fullName(s)}</td>
                  <td className="pr-3">
                    {s.className}-{s.section}
                  </td>
                  <td className="pr-3">
                    {!l ? (
                      <Pill tone="neutral">Not set</Pill>
                    ) : (
                      <button
                        onClick={() => void guardians.toggle(s.id).then((e) => e && toast.error(e))}
                      >
                        {l.active ? (
                          <Pill tone="success">Active</Pill>
                        ) : (
                          <Pill tone="danger">Closed</Pill>
                        )}
                      </button>
                    )}
                  </td>
                  <td className="pr-3">
                    {l?.phoneVerified ? (
                      <Pill tone="success">Yes</Pill>
                    ) : (
                      <span className="text-xs text-muted-foreground">No</span>
                    )}
                  </td>
                  <td className="text-right">
                    <button
                      onClick={() => setSid(s.id)}
                      className="rounded-full px-3 py-1 text-xs font-semibold text-brand hover:bg-brand-soft"
                    >
                      {l ? "Reset" : "Set"} password
                    </button>
                  </td>
                </tr>
              );
            })}
          </Table>
        </Card>
        <Card title={sid ? `Password for ${sid}` : "Set password"}>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Student">
              <select className={sInput} value={sid} onChange={(e) => setSid(e.target.value)}>
                <option value="">Choose student</option>
                {studs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} — {fullName(s)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`New password (min ${MIN_PASSWORD})`}>
              <input
                type="password"
                className={sInput}
                maxLength={64}
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <button className={sBtn}>Save password</button>
            <p className="flex gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-4 shrink-0" />
              Stored only as a scrambled code; nobody can read it back. Resetting asks the guardian
              to confirm their mobile again.
            </p>
          </form>
        </Card>
      </div>
      <Card title="Account delete requests">
        <Table head={["Date", "Student", "Reason", "Status", ""]} empty={!requests.length}>
          {requests.map((r) => (
            <tr key={r.id}>
              <td className="py-3 pr-3 whitespace-nowrap">{r.requestedOn}</td>
              <td className="pr-3">
                <StudentIdLink id={r.studentId} />{" "}
                <span className="text-xs text-muted-foreground">{name(r.studentId)}</span>
              </td>
              <td className="max-w-xs pr-3 text-sm">{r.reason}</td>
              <td className="pr-3">
                <Pill
                  tone={
                    r.status === "Pending"
                      ? "neutral"
                      : r.status === "Approved"
                        ? "success"
                        : "danger"
                  }
                >
                  {r.status}
                </Pill>
              </td>
              <td className="whitespace-nowrap text-right">
                {r.status === "Pending" && (
                  <>
                    <button
                      onClick={() =>
                        confirm(
                          `Close the app login for ${r.studentId}? School records are kept.`,
                        ) && void guardians.decideDelete(r.id, "Approved").then(decideDone)
                      }
                      className="rounded-full px-3 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
                    >
                      Close login
                    </button>
                    <button
                      onClick={() => void guardians.decideDelete(r.id, "Rejected").then(decideDone)}
                      className="rounded-full px-3 py-1 text-xs font-semibold hover:bg-muted"
                    >
                      Decline
                    </button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
