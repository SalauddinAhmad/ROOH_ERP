import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Lock, User, ShieldCheck, Smartphone, Wallet, GraduationCap, BriefcaseBusiness } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { findStudent } from "@/lib/portal-data";
import { findEmployee } from "@/lib/hr-store";
import { saveSession, saveStaffSession } from "@/lib/session";
import { Brand } from "@/components/app/Brand";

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

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (role === "student") {
      const s = findStudent(id, pw);
      if (!s) return setErr("Student ID or password is incorrect.");
      saveSession(s.id);
      navigate({ to: "/portal" });
    } else {
      const emp = findEmployee(id, pw);
      if (!emp) return setErr("Employee ID or password is incorrect.");
      saveStaffSession(emp.id);
      navigate({ to: "/staff" });
    }
  };

  const features: [typeof ShieldCheck, string][] = [
    [ShieldCheck, "Private, separate login for every student and employee"],
    [Smartphone, "Works like an app on your phone"],
    [Wallet, "Clear fee status, due dates and receipts"],
  ];

  const renderToggle = (mode: Mode) => (
    <div className={`grid grid-cols-2 gap-1 rounded-full p-1 ${mode === "glass" ? "bg-primary-foreground/10 border border-primary-foreground/15 backdrop-blur-md" : mode === "premium" ? "bg-primary/[0.06]" : "bg-primary/5"}`}>
      {([["student", "Student", GraduationCap], ["staff", "Staff", BriefcaseBusiness]] as const).map(([r, l, I]) => (
        <button
          key={r}
          type="button"
          onClick={() => { setRole(r); setErr(""); }}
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
      >
        Sign in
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
            <div className={`flex justify-between ${mode === "premium" ? "items-center" : ""}`}>
              <span className={`font-medium ${mode === "premium" ? "text-primary/75" : ""}`}>RIS-2026-001</span>
              <span className={mode === "premium" ? "text-brand" : "text-brand"}>fees due soon (popup)</span>
            </div>
            <div className={`flex justify-between ${mode === "premium" ? "items-center" : ""}`}>
              <span className={`font-medium ${mode === "premium" ? "text-primary/75" : ""}`}>RIS-2026-002</span>
              <span className={mode === "glass" ? "text-red-300" : mode === "premium" ? "text-destructive/70" : "text-destructive/80"}>fees overdue (account locked)</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between"><span className={`font-medium ${mode === "premium" ? "text-primary/75" : ""}`}>EMP-000</span><span className={mode === "premium" ? "text-primary/50" : ""}>Managing Director</span></div>
            <div className="flex justify-between"><span className={`font-medium ${mode === "premium" ? "text-primary/75" : ""}`}>EMP-002</span><span className={mode === "premium" ? "text-primary/50" : ""}>HR &amp; Admin Manager</span></div>
            <div className="flex justify-between"><span className={`font-medium ${mode === "premium" ? "text-primary/75" : ""}`}>EMP-001</span><span className={mode === "premium" ? "text-primary/50" : ""}>Class Teacher</span></div>
            <div className="flex justify-between"><span className={`font-medium ${mode === "premium" ? "text-primary/75" : ""}`}>EMP-014</span><span className={mode === "premium" ? "text-primary/50" : ""}>Accounts Officer</span></div>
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
    <div className="relative min-h-screen w-full bg-hero lg:bg-none lg:bg-cream lg:flex lg:flex-row">
      {/* Soft glass glows behind the mobile panel */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden lg:hidden" aria-hidden>
        <div className="absolute -top-20 -right-24 size-72 rounded-full bg-brand/25 blur-3xl" />
        <div className="absolute top-1/3 -left-24 size-80 rounded-full bg-primary-foreground/8 blur-3xl" />
        <div className="absolute -bottom-24 right-0 size-72 rounded-full bg-cream/10 blur-3xl" />
      </div>

      {/* Brand panel — desktop only */}
      <aside className="relative hidden overflow-hidden bg-hero px-6 text-primary-foreground sm:px-10 lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:p-16 xl:p-24">
        <div className="pointer-events-none absolute -bottom-24 -left-24 size-96 rounded-full bg-primary-foreground/5 blur-3xl" />
        <div className="pointer-events-none absolute -top-16 -right-16 size-72 rounded-full bg-brand/15 blur-3xl" />
        <div className="pointer-events-none absolute top-1/4 right-0 size-96 rounded-full bg-brand/10 blur-[120px]" />
        <div className="pointer-events-none absolute top-1/2 -left-10 size-72 rounded-full bg-cream/5 blur-[100px]" />

        <div className="relative z-10">
          <Brand light className="h-14" />
          <div className="mt-24 max-w-md">
            <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              One place for the whole school day.
            </h1>
            <p className="mt-6 mb-12 text-lg leading-relaxed text-cream/80">
              Students and guardians follow progress and fees. Staff manage daily tasks, forms and performance.
            </p>
            <ul className="space-y-7">
              {features.map(([I, t], i) => (
                <li key={i} className="group flex items-start gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-cream/15 bg-primary-foreground/5 transition-colors group-hover:border-brand/40 group-hover:bg-brand/15">
                    <I className="size-4 text-brand" strokeWidth={2.5} />
                  </span>
                  <span className="pt-2 text-[0.95rem] font-medium text-primary-foreground/90">{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="relative z-10 mt-12 text-xs font-bold uppercase tracking-[0.35em] text-primary-foreground/40">
          Knowledge · Character · Future
        </p>
      </aside>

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

      {/* Form panel — desktop only: floating premium card on warm cream field */}
      <main className="hidden flex-1 items-center justify-center px-10 py-16 lg:flex xl:px-24">
        <div className="w-full max-w-[460px] rounded-[2rem] border border-card/70 bg-card p-8 shadow-[0_40px_80px_-32px_rgba(0,57,60,0.25)] sm:p-10">
          <div className="mb-8 text-center">
            <h2 className="font-display text-3xl font-bold text-primary">Welcome back</h2>
            <p className="mt-2 text-sm text-primary/55">Sign in with the ID given by the school.</p>
          </div>
          {renderToggle("premium")}
          <div className="mt-7">{renderFields("premium")}</div>
          <div className="mt-8">{renderDemo("premium")}</div>
        </div>
      </main>
    </div>
  );
}
