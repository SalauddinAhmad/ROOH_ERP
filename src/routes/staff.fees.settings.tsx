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
import {
  SMS_PROVIDERS,
  activeSmsProfile,
  emptySmsProfile,
  fees,
  smsText,
  useFees,
  type SmsProfile,
} from "@/lib/fee-store";
import { getSmsSettingsFn, saveSmsSettingsFn } from "@/lib/sms-otp.functions";
import type { SmsSettingsView } from "@/lib/sms-otp.server";

export const Route = createFileRoute("/staff/fees/settings")({
  head: () => ({
    meta: [{ title: "Fees & SMS Settings — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: FeeSettingsPage,
});

const schema = z.object({
  graceDays: z.coerce.number().int().min(0, "must be 0 or more").max(60, "must be 60 or less"),
  smsProvider: v.oneOf(SMS_PROVIDERS),
  smsSenderId: v.req(20),
  smsApiUrl: z
    .string()
    .trim()
    .max(200)
    .refine((u) => !u || /^https:\/\//.test(u), "must start with https://")
    .default(""),
  smsUsername: z.string().trim().max(60).default(""),
  dueTemplate: z.string().trim().min(10, "is too short").max(320, "must be 320 characters or less"),
});

function FeeSettingsPage() {
  const cfg = useFees((s) => s.settings);
  const [tpl, setTpl] = useState(cfg.dueTemplate);
  const [provider, setProvider] = useState(cfg.smsProvider);
  const profile: SmsProfile =
    cfg.smsProfiles[provider] ??
    (provider === cfg.smsProvider ? activeSmsProfile(cfg) : emptySmsProfile());

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const profiles = { ...cfg.smsProfiles };
    if (d.smsProvider !== "Not connected")
      profiles[d.smsProvider] = {
        senderId: d.smsSenderId,
        apiUrl: d.smsApiUrl,
        username: d.smsUsername,
      };
    fees.saveSettings({
      graceDays: d.graceDays,
      smsProvider: d.smsProvider,
      smsSenderId: d.smsSenderId,
      smsApiUrl: d.smsApiUrl,
      dueTemplate: d.dueTemplate,
      smsProfiles: profiles,
    });
    toast.success("Settings saved");
  };
  const preview = smsText(tpl, {
    name: "Ayaan Rahman",
    id: "RIS-2026-001",
    due: "8,000",
    months: "Oct 2026",
  });
  const configured = SMS_PROVIDERS.filter(
    (p) => p !== "Not connected" && cfg.smsProfiles[p]?.apiUrl,
  );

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
          <div className="space-y-4">
            <label className="block text-sm font-medium">
              Active SMS provider
              <select
                name="smsProvider"
                required
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className={inputCls + " mt-1.5"}
              >
                {SMS_PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                    {cfg.smsProfiles[p]?.apiUrl ? " — saved" : ""}
                  </option>
                ))}
              </select>
            </label>
            {provider !== "Not connected" && (
              <>
                <Field
                  key={`s-${provider}`}
                  label="Sender ID / Masking"
                  name="smsSenderId"
                  required
                  defaultValue={profile.senderId}
                />
                <Field
                  key={`u-${provider}`}
                  label="API URL (from provider)"
                  name="smsApiUrl"
                  placeholder="https://..."
                  defaultValue={profile.apiUrl}
                />
                <Field
                  key={`n-${provider}`}
                  label="Username / Account (if any)"
                  name="smsUsername"
                  defaultValue={profile.username}
                />
              </>
            )}
            <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
              Each provider's details are saved separately, so you can switch companies any time
              without re-typing. For safety the API key is not saved here — the school's IT person
              puts it on the school server as <b>SMS_API_KEY</b>.
            </p>
            {configured.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Saved providers: {configured.join(", ")}
              </p>
            )}
          </div>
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

const loginCodeSchema = z.object({
  codeState: z.enum(["on", "off"]),
  provider: v.oneOf(SMS_PROVIDERS),
  senderId: v.req(20),
  apiUrl: z.string().trim().max(200).default(""),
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

/** Guardian login codes. Saved on the server; the API key stays in the server's SMS_API_KEY and is never shown. */
function LoginCodeCard() {
  const [cfg, setCfg] = useState<SmsSettingsView | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSmsSettingsFn()
      .then((r) => {
        if (r.settings) setCfg(r.settings);
        else setLoadErr("You do not have permission to change SMS settings.");
      })
      .catch((e: unknown) =>
        setLoadErr(e instanceof Error ? e.message : "The school server could not be reached."),
      );
  }, []);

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
          senderId: d.senderId,
          apiUrl: d.apiUrl,
          otpMinutes: d.otpMinutes,
          maxTries: d.maxTries,
          resendSeconds: d.resendSeconds,
          template: d.template,
        },
      });
      if (!r.ok) return void toast.error(r.message);
      const fresh = await getSmsSettingsFn();
      if (fresh.settings) setCfg(fresh.settings);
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
  return (
    <Card title="Guardian login code (SMS)" className="mt-5">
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
          label="SMS provider"
          name="provider"
          required
          defaultValue={cfg.provider}
          options={SMS_PROVIDERS}
        />
        <Field label="Sender ID" name="senderId" required defaultValue={cfg.senderId} />
        <Field
          label="API URL (https, from provider)"
          name="apiUrl"
          placeholder="https://..."
          defaultValue={cfg.apiUrl}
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
