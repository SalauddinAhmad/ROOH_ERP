import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { FeesPage, KV } from "@/components/app/fees-ui";
import {
  Field,
  SelectField,
  SubmitBtn,
  TextArea,
  inputCls,
  parseForm,
  v,
} from "@/components/app/forms";
import { fees, smsText, useFees } from "@/lib/fee-store";
import {
  addSmsGatewayFn,
  getSmsSettingsFn,
  listSmsGatewaysFn,
  saveSmsSettingsFn,
} from "@/lib/sms-otp.functions";
import type { SmsGatewayView, SmsSettingsView } from "@/lib/sms-otp.server";

export const Route = createFileRoute("/staff/fees/settings")({
  head: () => ({
    meta: [{ title: "Fees & SMS Settings — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: FeeSettingsPage,
});

const schema = z.object({
  graceDays: z.coerce.number().int().min(0, "must be 0 or more").max(60, "must be 60 or less"),
  dueTemplate: z.string().trim().min(10, "is too short").max(320, "must be 320 characters or less"),
});

function FeeSettingsPage() {
  const cfg = useFees((s) => s.settings);
  const [tpl, setTpl] = useState(cfg.dueTemplate);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    fees.saveSettings({
      graceDays: d.graceDays,
      dueTemplate: d.dueTemplate,
    });
    toast.success("Settings saved");
  };
  const preview = smsText(tpl, {
    name: "Ayaan Rahman",
    id: "RIS-2026-001",
    due: "8,000",
    months: "Oct 2026",
  });
  return (
    <FeesPage
      title="Fees & SMS Settings"
      subtitle="Guardian app lock rule and the school's SMS service."
    >
      <form onSubmit={save} noValidate className="grid gap-5 lg:grid-cols-2">
        <Card title="Guardian app fee lock">
          <div className="space-y-4">
            <Field
              label="Grace days after due date"
              name="graceDays"
              type="number"
              min={0}
              max={60}
              required
              defaultValue={cfg.graceDays}
            />
            <p className="text-sm text-muted-foreground">
              Guardians see a fee reminder popup when anything is due. After the due date + these
              days, results and profile are locked until paid.
            </p>
          </div>
        </Card>
        <Card title="SMS service">
          <p className="text-sm text-muted-foreground">
            SMS gateways are added and chosen in <b>Guardian login code (SMS)</b> below. Due
            reminders use the chosen gateway. The API key is kept on the school server as{" "}
            <b>SMS_API_KEY</b> and is never shown here.
          </p>
        </Card>
        <Card title="Due reminder message" className="lg:col-span-2">
          <div className="space-y-3">
            <label className="block text-sm font-medium">
              Message template
              <textarea
                name="dueTemplate"
                value={tpl}
                onChange={(e) => setTpl(e.target.value)}
                rows={3}
                maxLength={320}
                className={inputCls + " mt-1.5 h-auto py-3"}
              />
            </label>
            <p className="text-xs text-muted-foreground">
              Use {"{name}"}, {"{id}"}, {"{due}"}, {"{months}"}. {tpl.length}/320 characters.
            </p>
            <KV items={[["Preview", preview]]} />
          </div>
        </Card>
        <div className="lg:col-span-2">
          <SubmitBtn>Save settings</SubmitBtn>
        </div>
      </form>
      <LoginCodeCard />
    </FeesPage>
  );
}

const gatewaySchema = z.object({
  name: v.req(40),
  senderId: v.req(20),
  apiUrl: z
    .string()
    .trim()
    .max(200, "must be 200 characters or less")
    .refine((u) => /^https:\/\/\S+$/.test(u), "must start with https:// (from the provider)"),
});

const loginCodeSchema = z.object({
  codeState: z.enum(["on", "off"]),
  provider: v.req(40),
  otpMinutes: z.coerce.number().int().min(1, "must be 1 to 30").max(30, "must be 1 to 30"),
  maxTries: z.coerce.number().int().min(1, "must be 1 to 10").max(10, "must be 1 to 10"),
  resendSeconds: z.coerce.number().int().min(0, "must be 0 to 600").max(600, "must be 0 to 600"),
  template: z
    .string()
    .trim()
    .min(10, "is too short")
    .max(200, "must be 200 characters or less")
    .refine((t) => t.includes("{code}"), "must contain {code}"),
});

/** Guardian login codes and the SMS gateways. Saved on the server; the API key stays in SMS_API_KEY and is never shown. */
function LoginCodeCard() {
  const [cfg, setCfg] = useState<SmsSettingsView | null>(null);
  const [gateways, setGateways] = useState<SmsGatewayView[]>([]);
  const [loadErr, setLoadErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);

  const reload = async () => {
    const [s, g] = await Promise.all([getSmsSettingsFn(), listSmsGatewaysFn()]);
    if (!s.settings || !g.gateways) {
      setLoadErr("You do not have permission to change SMS settings.");
      return;
    }
    setCfg(s.settings);
    setGateways(g.gateways);
  };

  useEffect(() => {
    reload().catch((e: unknown) =>
      setLoadErr(e instanceof Error ? e.message : "The school server could not be reached."),
    );
  }, []);

  const addGateway = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const d = parseForm(gatewaySchema, e.currentTarget);
    if (!d) return;
    setBusy(true);
    try {
      const r = await addSmsGatewayFn({ data: d });
      if (!r.ok) return void toast.error(r.message);
      await reload();
      setAdding(false);
      toast.success("SMS gateway added");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not add the gateway. Nothing was changed.",
      );
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const d = parseForm(loginCodeSchema, e.currentTarget);
    if (!d) return;
    setBusy(true);
    try {
      const r = await saveSmsSettingsFn({
        data: {
          enabled: d.codeState === "on",
          provider: d.provider,
          otpMinutes: d.otpMinutes,
          maxTries: d.maxTries,
          resendSeconds: d.resendSeconds,
          template: d.template,
        },
      });
      if (!r.ok) return void toast.error(r.message);
      await reload();
      toast.success("Login code settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save. Nothing was changed.");
    } finally {
      setBusy(false);
    }
  };

  if (loadErr)
    return (
      <Card title="Guardian login code (SMS)" className="mt-5">
        <p className="text-sm text-muted-foreground">{loadErr}</p>
      </Card>
    );
  if (!cfg)
    return (
      <Card title="Guardian login code (SMS)" className="mt-5">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </Card>
    );
  const providerOptions = [
    { value: "Not connected", label: "Not connected" },
    ...gateways.map((g) => ({ value: g.name, label: g.name })),
  ];
  return (
    <Card title="Guardian login code (SMS)" className="mt-5">
      <div className="mb-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold">SMS gateways</p>
          {!adding && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="h-10 rounded-xl border px-4 text-sm font-medium"
            >
              Add gateway
            </button>
          )}
        </div>
        {gateways.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No gateway added yet. Add your SMS provider here; login codes stay off until one is
            chosen.
          </p>
        ) : (
          <ul className="space-y-2">
            {gateways.map((g) => (
              <li key={g.id} className="rounded-xl bg-muted p-3 text-sm">
                <b>{g.name}</b> · sender {g.senderId} · {new URL(g.apiUrl).host}
              </li>
            ))}
          </ul>
        )}
        {adding && (
          <form onSubmit={addGateway} className="space-y-3 rounded-2xl border p-4">
            <Field label="Gateway name" name="name" required placeholder="e.g. Provider name" />
            <Field label="Sender ID" name="senderId" required placeholder="ROOH" />
            <Field
              label="API URL (https, from provider)"
              name="apiUrl"
              required
              placeholder="https://..."
            />
            <p className="text-xs text-muted-foreground">
              The API key is not typed here. The school's IT person sets it on the server as
              SMS_API_KEY.
            </p>
            <div className="flex gap-3">
              <SubmitBtn>{busy ? "Adding…" : "Add gateway"}</SubmitBtn>
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="h-11 rounded-xl border px-4 text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
      <form onSubmit={save} className="space-y-4">
        <SelectField
          label="Login code"
          name="codeState"
          required
          defaultValue={cfg.enabled ? "on" : "off"}
          options={[
            { value: "on", label: "On — a code is texted after the password" },
            { value: "off", label: "Off — password only" },
          ]}
        />
        <SelectField
          label="SMS gateway"
          name="provider"
          required
          defaultValue={cfg.provider}
          options={providerOptions}
        />
        <Field
          label="Code valid (minutes)"
          name="otpMinutes"
          type="number"
          required
          defaultValue={String(cfg.otpMinutes)}
        />
        <Field
          label="Wrong tries allowed"
          name="maxTries"
          type="number"
          required
          defaultValue={String(cfg.maxTries)}
        />
        <Field
          label="Wait before resend (seconds)"
          name="resendSeconds"
          type="number"
          required
          defaultValue={String(cfg.resendSeconds)}
        />
        <TextArea
          label={`Message (must contain ${"{code}"})`}
          name="template"
          required
          defaultValue={cfg.template}
        />
        <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
          API key:{" "}
          {cfg.apiKeySet
            ? "set on the server."
            : "not set on the server yet. The school's IT person adds SMS_API_KEY to the server."}{" "}
          It is never shown here.
        </p>
        <SubmitBtn>{busy ? "Saving…" : "Save login code settings"}</SubmitBtn>
      </form>
    </Card>
  );
}
