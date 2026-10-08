import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Lock, User, GraduationCap, BriefcaseBusiness } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardians } from "@/lib/guardian-store";
import { findEmployee } from "@/lib/hr-store";
import { saveSession, saveStaffSession } from "@/lib/session";
import { Brand } from "@/components/app/Brand";
import loginIllustration from "@/assets/login-illustration.png";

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

type Role = "student" | "staff";
type Mode = "glass" | "light" | "premium";

function LoginPage() {
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>("student");
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ studentId: string; phone: string } | null>(null);
  const [code, setCode] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (role === "student") {
      setBusy(true);
      try {
        if (pending) {
          const bad = await guardians.verifyCode(pending.studentId, code);
          if (bad) return setErr(bad);
          saveSession(pending.studentId);
          return void navigate({ to: "/portal" });
        }
        const r = await guardians.signIn(id, pw);
        if ("error" in r) return setErr(r.error);
        setPw("");
        if (r.needCode) { setErr(""); setPending({ studentId: r.studentId, phone: r.phone }); return; }
        saveSession(r.studentId);
        navigate({ to: "/portal" });
      } finally { setBusy(false); }
    } else {
      const emp = findEmployee(id, pw);
      if (!emp) return setErr("Employee ID or password is incorrect.");
      saveStaffSession(emp.id);
      navigate({ to: "/staff" });
    }
  };

  const renderToggle = (mode: Mode) => (
    <div className={`grid grid-cols-2 gap-1 rounded-full p-1 ${mode === "glass" ? "bg-primary-foreground/10 border border-primary-foreground/15 backdrop-blur-md" : mode === "premium" ? "bg-primary/[0.06]" : "bg-primary/5"}`}>
      {([["student", "Student", GraduationCap], ["staff", "Staff", BriefcaseBusiness]] as const).map(([r, l, I]) => (
        <button
          key={r}
          type="button"
          onClick={() => { setRole(r); setErr(""); setPending(null); setCode(""); }}
          className={`flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold transition-all ${mode === "glass"
            ? `rounded-full ${role === r ? "bg-cream text-primary shadow-lg shadow-black/10" : "text-primary-foreground/60 hover:text-primary-foreground"}`
            : mode === "premium"
              ? `rounded-xl ${role === r ? "border border-primary/5 bg-card text-primary shadow-[0_4px_12px_-4px_rgba(0,57,60,0.15)]" : "text-primary/50 hover:text-primary"}`
              : `rounded-full ${role === r ? "bg-card text-primary shadow-sm" : "text-primary/50 hover:text-primary"}`}`}
        >
          <I className="size-4" /> {l}
        </button>
      ))}
    </div>
  );

  const renderFields = (mode: Mode) => (
    <form onSubmit={submit} className="space-y-4">
      {pending ? (
        <div>
          <Label htmlFor="otp" className={`mb-1.5 block text-sm font-medium ${mode === "glass" ? "text-primary-foreground/80" : "text-primary"}`}>SMS code</Label>
          <p className={`mb-2 text-xs ${mode === "glass" ? "text-primary-foreground/60" : "text-primary/50"}`}>We sent a 6-digit code to the guardian mobile {pending.phone}.</p>
          <Input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="000000"
            className={`h-13 rounded-2xl text-center text-lg tracking-[0.5em] ${mode === "glass" ? "border-primary-foreground/15 bg-primary-foreground/10 text-primary-foreground" : "text-primary"}`} />
          <button type="button" onClick={() => { setPending(null); setCode(""); setErr(""); }} className={`mt-2 text-xs font-semibold ${mode === "glass" ? "text-primary-foreground/70" : "text-brand"}`}>Use a different Student ID</button>
        </div>
      ) : (<>
      <div>
        <Label htmlFor="sid" className={`mb-2 block ${mode === "premium" ? "ml-1 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-primary/45" : `mb-1.5 block text-sm font-medium ${mode === "glass" ? "text-primary-foreground/80" : "text-primary"}`}`}>
          {role === "student" ? "Student ID" : "Employee ID"}
        </Label>
        <div className="relative">
          <User className={`absolute top-1/2 left-4 size-4 -translate-y-1/2 ${mode === "glass" ? "text-primary-foreground/50" : "text-primary/30"}`} />
          <Input
            id="sid"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder={role === "student" ? "RIS-2026-001" : "EMP-001"}
            autoComplete="username"
            className={`text-base transition-all ${mode === "glass"
              ? "h-13 rounded-2xl border-primary-foreground/15 bg-primary-foreground/10 pl-11 text-primary-foreground backdrop-blur-md placeholder:text-primary-foreground/35 focus-visible:border-brand focus-visible:bg-primary-foreground/15 focus-visible:ring-4 focus-visible:ring-brand/30"
              : mode === "premium"
                ? "h-14 rounded-2xl border-transparent bg-primary/[0.05] pl-11 font-medium text-primary shadow-none placeholder:text-primary/30 focus-visible:border-primary/20 focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/10"
                : "h-12 rounded-xl border-primary/10 pl-11 text-primary placeholder:text-primary/30 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/20"}`}
          />
        </div>
      </div>
      <div>
        <Label htmlFor="pw" className={`mb-2 block ${mode === "premium" ? "ml-1 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-primary/45" : `mb-1.5 block text-sm font-medium ${mode === "glass" ? "text-primary-foreground/80" : "text-primary"}`}`}>
          Password
        </Label>
        <div className="relative">
          <Lock className={`absolute top-1/2 left-4 size-4 -translate-y-1/2 ${mode === "glass" ? "text-primary-foreground/50" : "text-primary/30"}`} />
          <Input
            id="pw"
            type={show ? "text" : "password"}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="••••••"
            autoComplete="current-password"
            className={`text-base transition-all ${mode === "glass"
              ? "h-13 rounded-2xl border-primary-foreground/15 bg-primary-foreground/10 pr-11 pl-11 text-primary-foreground backdrop-blur-md placeholder:text-primary-foreground/35 focus-visible:border-brand focus-visible:bg-primary-foreground/15 focus-visible:ring-4 focus-visible:ring-brand/30"
              : mode === "premium"
                ? "h-14 rounded-2xl border-transparent bg-primary/[0.05] pr-11 pl-11 font-medium text-primary shadow-none placeholder:text-primary/30 focus-visible:border-primary/20 focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/10"
                : "h-12 rounded-xl border-primary/10 pr-11 pl-11 text-primary placeholder:text-primary/30 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/20"}`}
          />
          <button type="button" onClick={() => setShow(!show)} className={`absolute top-1/2 right-4 -translate-y-1/2 ${mode === "glass" ? "text-primary-foreground/50 hover:text-primary-foreground" : "text-primary/30 hover:text-primary/70"}`} aria-label="Show password">
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>
      </>)}
      {err && (
        <p className={`rounded-xl px-3 py-2 text-sm ${mode === "glass" ? "bg-destructive/25 text-primary-foreground" : "bg-destructive/10 text-destructive"}`}>
          {err}
        </p>
      )}
      <Button
        type="submit"
        className={`w-full bg-brand text-base font-bold text-brand-foreground transition-all active:scale-[0.98] ${mode === "glass"
          ? "h-13 rounded-full text-brand-foreground shadow-xl shadow-brand/30 hover:bg-brand/90 hover:shadow-2xl hover:shadow-brand/40"
          : mode === "premium"
            ? "mt-2 h-14 rounded-2xl shadow-[0_14px_28px_-10px] shadow-brand/50 hover:-translate-y-0.5 hover:shadow-[0_18px_32px_-10px] hover:shadow-brand/60"
            : "h-13 w-full rounded-xl text-sm shadow-xl shadow-brand/30 hover:bg-brand/90 hover:shadow-2xl hover:shadow-brand/40"}`}
        disabled={busy}
      >
        {pending ? "Verify & sign in" : "Sign in"}
      </Button>
    </form>
  );

  const renderDemo = (mode: Mode) => (
    <div className={`overflow-hidden rounded-2xl ${mode === "glass" ? "border border-primary-foreground/12 bg-primary-foreground/5 backdrop-blur-sm" : mode === "premium" ? "border border-primary/10 bg-primary/[0.03]" : "border border-cream bg-cream/30"}`}>
      <div className={`px-4 py-3 ${mode === "glass" ? "bg-primary-foreground/5" : mode === "premium" ? "border-b border-primary/5 px-5 pt-4" : "bg-cream/50"}`}>
        <h4 className={`text-[0.65rem] font-bold uppercase tracking-[0.18em] ${mode === "glass" ? "text-primary-foreground/70" : mode === "premium" ? "text-primary/40" : "text-xs text-primary/70"}`}>
          {mode === "premium" ? "Demo credentials" : "Demo accounts (password 123456)"}
        </h4>
      </div>
      <div className={`space-y-2 p-4 text-xs leading-relaxed ${mode === "glass" ? "text-primary-foreground/85" : mode === "premium" ? "px-5 py-4" : "text-primary/80"}`}>
        {role === "student" ? (
          <>
            <div className="flex justify-between"><span className="font-medium">RIS-2026-001</span><span className="text-brand">sample student</span></div>
            <div className="flex justify-between"><span className="font-medium">RIS-2026-002</span><span className="text-brand">sample student</span></div>
          </>
        ) : (
          <>
            <div className="flex justify-between"><span className="font-medium">EMP-000</span><span>Managing Director</span></div>
            <div className="flex justify-between"><span className="font-medium">EMP-002</span><span>HR &amp; Admin Manager</span></div>
            <div className="flex justify-between"><span className="font-medium">EMP-001</span><span>Class Teacher</span></div>
            <div className="flex justify-between"><span className="font-medium">EMP-014</span><span>Accounts Officer</span></div>
          </>
        )}
        {mode === "premium" && (
          <p className="mt-3 border-t border-primary/10 pt-3 text-[0.65rem] font-semibold tracking-wider text-primary/40">
            Password: <span className="font-mono">123456</span>
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen w-full bg-hero lg:bg-none lg:bg-primary/[0.07]">
      {/* Soft glass glows behind the mobile panel */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden lg:hidden" aria-hidden>
        <div className="absolute -top-20 -right-24 size-72 rounded-full bg-brand/25 blur-3xl" />
        <div className="absolute top-1/3 -left-24 size-80 rounded-full bg-primary-foreground/8 blur-3xl" />
        <div className="absolute -bottom-24 right-0 size-72 rounded-full bg-cream/10 blur-3xl" />
      </div>

      {/* Mobile app screen — light, clean, glass card over soft brand glows */}
      <section className="relative z-10 flex min-h-screen flex-col overflow-hidden bg-background lg:hidden">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -top-32 left-1/2 h-80 w-[140%] -translate-x-1/2 rounded-b-[50%] bg-cream" />
          <div className="absolute top-40 -right-20 size-64 rounded-full bg-brand/30 blur-3xl" />
          <div className="absolute top-72 -left-24 size-72 rounded-full bg-primary/20 blur-3xl" />
        </div>

        <div className="relative flex flex-col items-center px-6 pt-16 text-center">
          <div className="flex w-full justify-center"><Brand className="h-16" /></div>
          <h1 className="font-display mt-10 text-3xl font-bold tracking-tight text-primary">Welcome back</h1>
          <p className="mt-1.5 text-sm text-primary/60">Sign in with the ID given by the school.</p>
        </div>

        <div className="relative mx-5 mt-8 rounded-[2rem] border border-card/70 bg-card/55 p-5 shadow-[0_20px_50px_-20px_rgba(0,57,60,0.35)] backdrop-blur-2xl">
          {renderToggle("light")}
          <div className="mt-6">{renderFields("light")}</div>
        </div>

        <div className="relative mx-5 mt-5">{renderDemo("light")}</div>
        <p className="relative mt-auto py-6 text-center text-[0.65rem] font-medium uppercase tracking-[0.25em] text-primary/35">
          Knowledge · Character · Future
        </p>
      </section>

      {/* Desktop — floating split card: teal form panel + illustration, like a premium product modal */}
      <div className="hidden min-h-screen items-center justify-center p-10 lg:flex xl:p-14">
        <div className="grid w-full max-w-6xl overflow-hidden rounded-[2.5rem] bg-card shadow-[0_60px_120px_-48px_rgba(0,57,60,0.45)] lg:grid-cols-2">
          {/* Form side */}
          <div className="relative flex flex-col justify-center overflow-hidden bg-hero px-8 py-14 text-primary-foreground lg:px-12">
            <div className="pointer-events-none absolute -bottom-24 -left-24 size-80 rounded-full bg-primary-foreground/5 blur-3xl" />
            <div className="pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-brand/20 blur-3xl" />

            <div className="relative z-10 mx-auto w-full max-w-sm">
              <div className="flex justify-center"><Brand light className="h-10" /></div>
              <h1 className="font-display mt-6 text-center text-3xl font-bold tracking-tight">Welcome back</h1>
              <p className="mt-1.5 text-center text-sm text-cream/70">Sign in with the ID given by the school.</p>

              <div className="mt-7">{renderToggle("glass")}</div>
              <div className="mt-6">{renderFields("glass")}</div>
              <div className="mt-7">{renderDemo("glass")}</div>
            </div>
          </div>

          {/* Illustration side */}
          <div className="relative hidden flex-col bg-cream/40 lg:flex">
            <img
              src={loginIllustration}
              alt="Teacher working on the school ERP"
              width={1024}
              height={1280}
              className="h-full w-full object-cover"
            />
            <p className="absolute bottom-6 left-0 right-0 text-center text-[0.65rem] font-bold uppercase tracking-[0.3em] text-primary/45">
              Knowledge · Character · Future
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
