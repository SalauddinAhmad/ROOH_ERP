import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { guardians } from "@/lib/guardian-store";
import { findEmployee } from "@/lib/hr-store";
import { saveSession, saveStaffSession } from "@/lib/session";
import { Brand } from "@/components/app/Brand";
import loginArt from "@/assets/login-illustration.png";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign In — ROOH International School ERP" },
      { name: "description", content: "Sign in to ROOH School's student portal or staff workspace." },
      { property: "og:title", content: "ROOH International School — Sign In" },
      { property: "og:description", content: "Student portal and staff workspace for ROOH International School." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});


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
  useEffect(() => { const v = localStorage.getItem("rooh-remember-id"); if (v) setId(v); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    if (!pending) { if (remember) localStorage.setItem("rooh-remember-id", id.trim()); else localStorage.removeItem("rooh-remember-id"); }
    try {
      if (pending) {
        const bad = await guardians.verifyCode(pending.studentId, code);
        if (bad) return setErr(bad);
        saveSession(pending.studentId);
        return void navigate({ to: "/portal" });
      }
      const emp = findEmployee(id.trim(), pw);
      if (emp) { saveStaffSession(emp.id); return void navigate({ to: "/staff" }); }
      const r = await guardians.signIn(id.trim(), pw);
      if ("error" in r) return setErr(/locked|try again in/i.test(r.error) ? r.error : "ID or password is incorrect.");
      setPw("");
      if (r.needCode) { setErr(""); setPending({ studentId: r.studentId, phone: r.phone }); return; }
      saveSession(r.studentId);
      navigate({ to: "/portal" });
    } finally { setBusy(false); }
  };

  const field = "h-11 rounded-none border-0 border-b border-primary/15 bg-transparent px-0 text-base text-primary shadow-none placeholder:text-primary/40 focus-visible:border-brand focus-visible:ring-0";

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-hero p-4 sm:p-8">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl shadow-[0_40px_80px_-30px_rgba(0,0,0,0.45)] lg:grid-cols-2">
        {/* Illustration panel — desktop only */}
        <div className="relative hidden lg:block">
          <img src={loginArt} alt="" className="absolute inset-0 h-full w-full object-cover" />
        </div>

        {/* Login card — glass on mobile, solid beside the illustration on desktop */}
        <div className="bg-card/90 px-7 py-10 backdrop-blur-md sm:px-10 lg:bg-card lg:backdrop-blur-none">
          <div className="flex justify-center"><Brand className="h-16" /></div>
          <h1 className="font-display mt-5 text-center text-xl font-bold text-primary">Login</h1>

          <form onSubmit={submit} className="mt-8 space-y-7">
            {pending ? (
              <div>
                <p className="mb-2 text-xs text-primary/60">We sent a 6-digit code to the guardian mobile {pending.phone}.</p>
                <Input id="otp" aria-label="SMS code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="SMS code" className={`${field} tracking-[0.3em]`} />
                <button type="button" onClick={() => { setPending(null); setCode(""); setErr(""); }} className="mt-2 text-xs font-semibold text-brand">Use a different ID</button>
              </div>
            ) : (<>
              <Input id="sid" aria-label="User ID" value={id} onChange={(e) => setId(e.target.value)} placeholder="User ID" autoComplete="username" className={field} />
              <div className="flex items-end gap-2">
                <Input id="pw" aria-label="Password" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" autoComplete="current-password" className={field} />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
                  className="grid h-10 w-12 shrink-0 place-items-center rounded-md bg-muted text-primary hover:bg-muted/70">
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <div className="flex items-center justify-between text-sm">
                <label className="flex cursor-pointer items-center gap-2.5 text-primary/80">
                  <button type="button" role="checkbox" aria-checked={remember} onClick={() => setRemember(!remember)}
                    className={`grid size-5 place-items-center rounded border ${remember ? "border-brand bg-brand text-brand-foreground" : "border-primary/25 bg-card"}`}>
                    {remember && <Check className="size-3.5" strokeWidth={3} />}
                  </button>
                  Remember Me
                </label>
                <button type="button" onClick={() => setForgot(!forgot)} className="font-medium text-brand hover:underline">Forgot Your Password?</button>
              </div>
              {forgot && <p className="rounded-lg bg-cream/60 px-3 py-2 text-xs text-primary/80">Please contact the school office to reset your password.</p>}
            </>)}
            {err && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
            <Button type="submit" disabled={busy} className="h-12 w-full rounded-md bg-brand text-base font-semibold text-brand-foreground hover:bg-brand/90">
              {pending ? "Verify & Log in" : "Log in"}
            </Button>
          </form>

          <div className="mt-8 rounded-xl border border-primary/10 bg-primary/[0.03] p-4 text-xs text-primary/75">
            <p className="mb-2 text-[0.65rem] font-bold uppercase tracking-[0.16em] text-primary/45">Demo accounts · password 123456</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1">
              <span>RIS-2026-001 · Student</span><span>EMP-000 · MD</span>
              <span>RIS-2026-002 · Student</span><span>EMP-001 · Teacher</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
