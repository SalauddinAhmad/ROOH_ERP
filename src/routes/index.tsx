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

  const renderToggle = (mode: "glass" | "light") => (
    <div className={`grid grid-cols-2 gap-1 rounded-full p-1 ${mode === "glass" ? "bg-primary-foreground/10 border border-primary-foreground/15 backdrop-blur-md" : "bg-primary/5"}`}>
      {([["student", "Student", GraduationCap], ["staff", "Staff", BriefcaseBusiness]] as const).map(([r, l, I]) => (
        <button
          key={r}
          type="button"
          onClick={() => { setRole(r); setErr(""); }}
          className={`flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-all ${mode === "glass"
            ? role === r
              ? "bg-cream text-primary shadow-lg shadow-black/10"
              : "text-primary-foreground/60 hover:text-primary-foreground"
            : role === r
              ? "bg-card text-primary shadow-sm"
              : "text-primary/50 hover:text-primary"}`}
        >
          <I className="size-4" /> {l}
        </button>
      ))}
    </div>
  );

  const renderFields = (mode: "glass" | "light") => (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <Label htmlFor="sid" className={`mb-1.5 block text-sm font-medium ${mode === "glass" ? "text-primary-foreground/80" : "text-primary"}`}>
          {role === "student" ? "Student ID" : "Employee ID"}
        </Label>
        <div className="relative">
          <User className={`absolute top-1/2 left-4 size-4 -translate-y-1/2 ${mode === "glass" ? "text-primary-foreground/50" : "text-primary/40"}`} />
          <Input
            id="sid"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder={role === "student" ? "RIS-2026-001" : "EMP-001"}
            autoComplete="username"
            className={`h-13 rounded-2xl text-base transition-all ${mode === "glass"
              ? "border-primary-foreground/15 bg-primary-foreground/10 pl-11 text-primary-foreground backdrop-blur-md placeholder:text-primary-foreground/35 focus-visible:border-brand focus-visible:bg-primary-foreground/15 focus-visible:ring-4 focus-visible:ring-brand/30"
              : "h-12 rounded-xl border-primary/10 pl-11 text-primary placeholder:text-primary/30 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/20"}`}
          />
        </div>
      </div>
      <div>
        <Label htmlFor="pw" className={`mb-1.5 block text-sm font-medium ${mode === "glass" ? "text-primary-foreground/80" : "text-primary"}`}>
          Password
        </Label>
        <div className="relative">
          <Lock className={`absolute top-1/2 left-4 size-4 -translate-y-1/2 ${mode === "glass" ? "text-primary-foreground/50" : "text-primary/40"}`} />
          <Input
            id="pw"
            type={show ? "text" : "password"}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="••••••"
            autoComplete="current-password"
            className={`text-base transition-all ${mode === "glass"
              ? "h-13 rounded-2xl border-primary-foreground/15 bg-primary-foreground/10 pr-11 pl-11 text-primary-foreground backdrop-blur-md placeholder:text-primary-foreground/35 focus-visible:border-brand focus-visible:bg-primary-foreground/15 focus-visible:ring-4 focus-visible:ring-brand/30"
              : "h-12 rounded-xl border-primary/10 pr-11 pl-11 text-primary placeholder:text-primary/30 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/20"}`}
          />
          <button type="button" onClick={() => setShow(!show)} className={`absolute top-1/2 right-4 -translate-y-1/2 ${mode === "glass" ? "text-primary-foreground/50 hover:text-primary-foreground" : "text-primary/40 hover:text-primary"}`} aria-label="Show password">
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
        className={`h-13 w-full bg-brand text-base font-bold text-brand-foreground shadow-xl shadow-brand/30 transition-all hover:bg-brand/90 hover:shadow-2xl hover:shadow-brand/40 active:scale-[0.98] ${mode === "glass" ? "rounded-full" : "rounded-xl text-sm"}`}
      >
        Sign in
      </Button>
    </form>
  );

  const renderDemo = (mode: "glass" | "light") => (
    <div className={`overflow-hidden rounded-2xl ${mode === "glass" ? "border border-primary-foreground/12 bg-primary-foreground/5 backdrop-blur-sm" : "border border-cream bg-cream/30"}`}>
      <div className={`px-4 py-3 ${mode === "glass" ? "bg-primary-foreground/5" : "bg-cream/50"}`}>
        <h4 className={`text-xs font-bold uppercase tracking-wider ${mode === "glass" ? "text-primary-foreground/70" : "text-primary/70"}`}>
          Demo accounts (password 123456)
        </h4>
      </div>
      <div className={`space-y-2 p-4 text-xs leading-relaxed ${mode === "glass" ? "text-primary-foreground/85" : "text-primary/80"}`}>
        {role === "student" ? (
          <>
            <div className="flex justify-between"><span className="font-medium">RIS-2026-001</span><span className="text-brand">fees due soon (popup)</span></div>
            <div className="flex justify-between"><span className="font-medium">RIS-2026-002</span><span className={mode === "glass" ? "text-red-300" : "text-destructive/80"}>fees overdue (account locked)</span></div>
          </>
        ) : (
          <>
            <div className="flex justify-between"><span className="font-medium">EMP-000</span><span>Managing Director</span></div>
            <div className="flex justify-between"><span className="font-medium">EMP-002</span><span>HR &amp; Admin Manager</span></div>
            <div className="flex justify-between"><span className="font-medium">EMP-001</span><span>Class Teacher</span></div>
            <div className="flex justify-between"><span className="font-medium">EMP-014</span><span>Accounts Officer</span></div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen w-full bg-hero lg:bg-none lg:bg-background lg:flex lg:flex-row">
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

        <div className="relative z-10">
          <Brand light className="h-14" />
          <div className="mt-24 max-w-md">
            <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              One place for the whole school day.
            </h1>
            <p className="mt-6 mb-10 text-lg leading-relaxed text-cream/80">
              Students and guardians follow progress and fees. Staff manage daily tasks, forms and performance.
            </p>
            <ul className="space-y-6">
              {features.map(([I, t], i) => (
                <li key={i} className="flex items-start gap-4">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-cream/20 bg-primary-foreground/5">
                    <I className="size-3.5 text-brand" strokeWidth={2.5} />
                  </span>
                  <span className="text-base text-primary-foreground/90">{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="relative z-10 mt-12 text-xs font-medium uppercase tracking-[0.2em] text-primary-foreground/40">
          Knowledge · Character · Future
        </p>
      </aside>

      {/* Mobile app screen — teal hero + light sheet (two-tone, not one flat color) */}
      <section className="relative z-10 flex min-h-screen flex-col lg:hidden">
        <div className="relative bg-hero px-6 pt-14 pb-28 text-primary-foreground">
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            <div className="absolute -top-20 -right-24 size-72 rounded-full bg-brand/25 blur-3xl" />
            <div className="absolute -bottom-24 -left-20 size-80 rounded-full bg-primary-foreground/8 blur-3xl" />
            <div className="absolute top-1/2 -right-10 size-56 rounded-full bg-cream/10 blur-3xl" />
          </div>
          <div className="relative flex flex-col items-center text-center">
            <div className="rounded-2xl bg-cream px-6 py-4 shadow-2xl shadow-black/25">
              <Brand className="h-12" />
            </div>
            <h1 className="font-display mt-7 text-4xl font-bold tracking-tight">Sign In</h1>
            <p className="mt-2 text-sm leading-relaxed text-primary-foreground/65">
              Sign in with the ID given by the school.
            </p>
          </div>
        </div>

        <div className="relative -mt-16 flex-1 rounded-t-[2.25rem] bg-background px-6 pt-9 pb-safe shadow-[0_-12px_40px_-12px_rgba(0,20,25,0.45)]">
          <div className="mx-auto w-full max-w-sm">
            {renderToggle("light")}
            <div className="mt-7">{renderFields("light")}</div>
            <div className="mt-7">{renderDemo("light")}</div>
            <p className="mt-10 pb-4 text-center text-[0.65rem] font-medium uppercase tracking-[0.25em] text-primary/35">
              Knowledge · Character · Future
            </p>
          </div>
        </div>
      </section>

      {/* Form panel — desktop only */}
      <main className="hidden flex-1 items-center justify-center px-10 lg:flex xl:p-24">
        <div className="w-full max-w-sm">
          <div className="mb-8">
            <h2 className="font-display text-2xl font-bold text-primary sm:text-3xl">Welcome back</h2>
            <p className="mt-2 text-sm text-primary/60">Sign in with the ID given by the school.</p>
          </div>
          {renderToggle("light")}
          <div className="mt-6">{renderFields("light")}</div>
          <div className="mt-10">{renderDemo("light")}</div>
        </div>
      </main>
    </div>
  );
}
