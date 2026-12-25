import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { guardians } from "@/lib/guardian-store";
import { findEmployee } from "@/lib/hr-store";
import { getSettings } from "@/lib/settings-store";
import { saveServerStaffSession, saveSession, saveStaffSession } from "@/lib/session";
import { serverLogout, serverStaffLogin } from "@/lib/auth.functions";
import { Brand, PoweredBy } from "@/components/app/Brand";
import loginArt from "@/assets/login-illustration.png";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign In — ROOH International School ERP" },
      {
        name: "description",
        content: "Sign in to ROOH School's student portal or staff workspace.",
      },
      { property: "og:title", content: "ROOH International School — Sign In" },
      {
        property: "og:description",
        content: "Student portal and staff workspace for ROOH International School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

const DEMO = [
  { id: "RIS-2026-001", role: "Student" },
  { id: "RIS-2026-002", role: "Student" },
  { id: "EMP-000", role: "MD" },
  { id: "EMP-001", role: "Teacher" },
];

function LoginPage() {
  const navigate = useNavigate();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ studentId: string; phone: string } | null>(null);
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(true);
  const [forgot, setForgot] = useState(false);
  useEffect(() => {
    const v = localStorage.getItem("rooh-remember-id");
    if (v) setId(v);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    if (!pending) {
      if (remember) localStorage.setItem("rooh-remember-id", id.trim());
      else localStorage.removeItem("rooh-remember-id");
    }
    try {
      if (pending) {
        const bad = await guardians.verifyCode(pending.studentId, code);
        if (bad) return setErr(bad);
        await serverLogout().catch(() => {});
        saveSession(pending.studentId);
        return void navigate({ to: "/portal" });
      }
      // Central server first; IDs not yet moved to the server use the demo login below.
      const srv = await serverStaffLogin({ data: { id: id.trim(), password: pw } }).catch(() => ({
        status: "no-account" as const,
      }));
      if (srv.status === "error") return setErr(srv.message);
      if (srv.status === "ok") {
        if (saveServerStaffSession(srv.employee)) return void navigate({ to: "/staff" });
        await serverLogout().catch(() => {});
        return setErr("This login is turned off. Please contact HR.");
      }
      const account = getSettings().users.find(
        (u) =>
          u.empId.toLowerCase() === id.trim().toLowerCase() ||
          u.username.toLowerCase() === id.trim().toLowerCase(),
      );
      const emp =
        account?.active === false ? null : await findEmployee(account?.empId ?? id.trim(), pw);
      // A demo or guardian login must not keep an earlier staff member's server session in this browser.
      if (emp) {
        await serverLogout().catch(() => {});
        saveStaffSession(emp.id);
        return void navigate({ to: "/staff" });
      }
      const r = await guardians.signIn(id.trim(), pw);
      if ("error" in r)
        return setErr(
          /locked|try again in/i.test(r.error) ? r.error : "ID or password is incorrect.",
        );
      setPw("");
      if (r.needCode) {
        setErr("");
        setPending({ studentId: r.studentId, phone: r.phone });
        return;
      }
      await serverLogout().catch(() => {});
      saveSession(r.studentId);
      navigate({ to: "/portal" });
    } finally {
      setBusy(false);
    }
  };

  // Underline row: the rule runs the full width and warms up to orange while typing.
  const line =
    "flex items-center gap-2.5 border-b border-primary/25 transition-colors focus-within:border-brand";
  const field =
    "h-11 min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 text-[0.95rem] text-primary shadow-none placeholder:text-primary/50 focus-visible:ring-0";

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-stage px-4 py-10 sm:px-8 sm:py-14">
      {/* ambient light on the stage */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-float-slow absolute -left-16 -top-20 size-60 rounded-full bg-brand/25 blur-[80px] sm:size-80" />
        <div className="animate-float-slower absolute -right-20 top-1/3 size-64 rounded-full bg-primary-foreground/10 blur-[90px] sm:size-96" />
        <div className="login-dots absolute inset-x-0 top-0 h-64 opacity-25 [mask-image:radial-gradient(70%_65%_at_50%_0%,#000,transparent)]" />
      </div>

      <div className="relative z-10 w-full max-w-5xl">
        <div className="rounded-[30px] bg-gradient-to-b from-white/30 via-white/12 to-white/5 p-px shadow-luxe">
          <div className="grid overflow-hidden rounded-[29px] lg:grid-cols-[1.02fr_1fr]">
            {/* Illustration panel — desktop only */}
            <div className="relative hidden lg:block">
              <img src={loginArt} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-9">
                <p className="font-display text-2xl font-bold leading-snug text-primary-foreground">
                  One login for the whole school.
                </p>
                <p className="mt-2.5 max-w-xs text-sm leading-relaxed text-primary-foreground/75">
                  Attendance, results, fees and calendar for families — the full workspace for
                  staff.
                </p>
              </div>
            </div>

            {/* Login card — glass on mobile, solid beside the illustration on desktop */}
            <div className="relative bg-card/95 px-6 py-9 backdrop-blur-xl sm:px-10 sm:py-12">
              <div className="mx-auto w-full max-w-sm">
                <div className="flex justify-center">
                  <Brand className="h-14" />
                </div>
                <h1 className="font-display mt-6 text-center text-[1.6rem] font-bold tracking-tight text-primary">
                  Login
                </h1>
                <p className="mt-1.5 text-center text-[0.8rem] text-primary/65">
                  Sign in to continue
                </p>

                <form onSubmit={submit} className="mt-7 space-y-6">
                  {pending ? (
                    <div className="rounded-2xl border border-brand/30 bg-brand/[0.07] p-4">
                      <p className="text-xs leading-relaxed text-primary/80">
                        We sent a 6-digit code to the guardian mobile{" "}
                        <span className="font-semibold text-primary">{pending.phone}</span>.
                      </p>
                      <Input
                        id="otp"
                        aria-label="SMS code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                        placeholder="SMS code"
                        className="mt-3 h-12 rounded-xl border border-primary/20 bg-card px-4 text-center text-lg font-semibold tracking-[0.35em] shadow-none placeholder:tracking-normal placeholder:text-primary/40 focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPending(null);
                          setCode("");
                          setErr("");
                        }}
                        className="mt-3 text-xs font-semibold text-brand-ink hover:underline"
                      >
                        Use a different ID
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-6">
                        <div className={line}>
                          <Input
                            id="sid"
                            aria-label="User ID"
                            value={id}
                            onChange={(e) => setId(e.target.value)}
                            placeholder="User ID"
                            autoComplete="username"
                            className={field}
                          />
                        </div>
                        <div className={line}>
                          <Input
                            id="pw"
                            aria-label="Password"
                            type={show ? "text" : "password"}
                            value={pw}
                            onChange={(e) => setPw(e.target.value)}
                            placeholder="Password"
                            autoComplete="current-password"
                            className={field}
                          />
                          <button
                            type="button"
                            onClick={() => setShow(!show)}
                            aria-label={show ? "Hide password" : "Show password"}
                            className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/12 bg-primary/[0.07] text-primary/75 transition-colors hover:bg-primary/12 hover:text-primary"
                          >
                            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-[0.8rem]">
                        <label className="flex cursor-pointer items-center gap-2.5 text-primary/85">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={remember}
                            onClick={() => setRemember(!remember)}
                            className={`grid size-[18px] shrink-0 place-items-center rounded-[6px] border transition-colors ${remember ? "border-brand bg-brand text-brand-foreground" : "border-primary/30 bg-card hover:border-primary/50"}`}
                          >
                            {remember && <Check className="size-3" strokeWidth={3.5} />}
                          </button>
                          Remember Me
                        </label>
                        <button
                          type="button"
                          onClick={() => setForgot(!forgot)}
                          className="font-medium text-brand-ink hover:underline"
                        >
                          Forgot Your Password?
                        </button>
                      </div>
                      {forgot && (
                        <p className="rounded-xl bg-cream/70 px-3.5 py-2.5 text-xs leading-relaxed text-primary/85">
                          Please contact the school office to reset your password.
                        </p>
                      )}
                    </>
                  )}
                  {err && (
                    <p className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-[0.8rem] text-destructive">
                      {err}
                    </p>
                  )}
                  <Button
                    type="submit"
                    disabled={busy}
                    className="bg-brand-gradient h-12 w-full rounded-xl border-0 text-[0.95rem] font-semibold tracking-wide text-brand-foreground shadow-brand-glow transition hover:-translate-y-px hover:brightness-105 active:translate-y-0"
                  >
                    {busy && <Loader2 className="size-4 animate-spin" />}
                    {pending ? "Verify & Log in" : "Log in"}
                  </Button>
                </form>

                <div className="mt-7 rounded-2xl border border-primary/12 bg-primary/[0.04] p-3.5">
                  <p className="mb-2.5 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-primary/60">
                    Demo accounts · password 123456
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DEMO.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setId(d.id);
                          setPw("123456");
                          setErr("");
                          setPending(null);
                          setForgot(false);
                        }}
                        className="rounded-lg border border-primary/12 bg-card px-2.5 py-1.5 text-left transition-colors hover:border-brand/60 hover:bg-brand/[0.07]"
                      >
                        <span className="block truncate text-[0.7rem] font-semibold text-primary/90">
                          {d.id}
                        </span>
                        <span className="block text-[0.62rem] text-primary/60">{d.role}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col items-center gap-2.5">
          <div className="flex items-center gap-3 text-cream/40" aria-hidden>
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-cream/40" />
            <span className="size-1.5 rotate-45 bg-brand" />
            <span className="h-px w-10 bg-gradient-to-l from-transparent to-cream/40" />
          </div>
          <PoweredBy variant="dark" className="backdrop-blur-md" />
          <p className="text-[0.65rem] tracking-wide text-cream/45">
            © {new Date().getFullYear()} ROOH International School · All rights reserved
          </p>
        </div>
      </div>
    </div>
  );
}
