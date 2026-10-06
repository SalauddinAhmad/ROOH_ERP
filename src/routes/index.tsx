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

  return (
    <div className="flex min-h-screen w-full flex-col bg-background lg:flex-row">
      {/* Brand panel — full half on desktop, compact app-style hero on mobile */}
      <aside className="relative overflow-hidden bg-hero px-6 pt-10 pb-8 text-primary-foreground sm:px-10 lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:p-16 xl:p-24">
        <div className="pointer-events-none absolute -bottom-24 -left-24 size-96 rounded-full bg-primary-foreground/5 blur-3xl" />
        <div className="pointer-events-none absolute -top-16 -right-16 size-72 rounded-full bg-brand/15 blur-3xl" />

        <div className="relative z-10">
          <Brand light className="h-11 lg:h-14" />
          <div className="mt-8 max-w-md lg:mt-24">
            <h1 className="font-display text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-5xl xl:text-6xl">
              One place for the whole school day.
            </h1>
            <p className="mt-4 hidden text-lg leading-relaxed text-cream/80 sm:block lg:mt-6 lg:mb-10">
              Students and guardians follow progress and fees. Staff manage daily tasks, forms and performance.
            </p>
            <ul className="mt-8 hidden space-y-6 lg:block">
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

        <p className="relative z-10 mt-8 text-xs font-medium uppercase tracking-[0.2em] text-primary-foreground/40 lg:mt-12">
          Knowledge · Character · Future
        </p>
      </aside>

      {/* Form panel — app-like card on mobile, airy surface on desktop */}
      <main className="flex flex-1 items-start justify-center px-5 py-8 sm:px-10 lg:items-center lg:p-16 xl:p-24">
        <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
          <div className="mb-8">
            <h2 className="font-display text-2xl font-bold text-primary sm:text-3xl">Welcome back</h2>
            <p className="mt-2 text-sm text-primary/60">Sign in with the ID given by the school.</p>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-primary/5 p-1">
            {([["student", "Student", GraduationCap], ["staff", "Staff", BriefcaseBusiness]] as const).map(([r, l, I]) => (
              <button key={r} type="button" onClick={() => { setRole(r); setErr(""); }} className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-all ${role === r ? "bg-card text-primary shadow-sm" : "text-primary/50 hover:text-primary"}`}>
                <I className="size-4" /> {l}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="sid" className="mb-1.5 block text-sm font-medium text-primary">{role === "student" ? "Student ID" : "Employee ID"}</Label>
              <div className="relative">
                <User className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-primary/40" />
                <Input id="sid" value={id} onChange={(e) => setId(e.target.value)} placeholder={role === "student" ? "RIS-2026-001" : "EMP-001"} autoComplete="username" className="h-12 rounded-xl border-primary/10 pl-11 text-primary transition-all placeholder:text-primary/30 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/20" />
              </div>
            </div>
            <div>
              <Label htmlFor="pw" className="mb-1.5 block text-sm font-medium text-primary">Password</Label>
              <div className="relative">
                <Lock className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-primary/40" />
                <Input id="pw" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••" autoComplete="current-password" className="h-12 rounded-xl border-primary/10 pr-11 pl-11 text-primary transition-all placeholder:text-primary/30 focus-visible:border-brand focus-visible:ring-4 focus-visible:ring-brand/20" />
                <button type="button" onClick={() => setShow(!show)} className="absolute top-1/2 right-4 -translate-y-1/2 text-primary/40 hover:text-primary" aria-label="Show password">
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            {err && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
            <Button type="submit" className="h-12 w-full rounded-xl bg-brand text-sm font-bold text-brand-foreground shadow-lg shadow-brand/20 transition-all hover:bg-brand/90 hover:shadow-xl active:scale-[0.98]">Sign in</Button>
          </form>

          <div className="mt-10 overflow-hidden rounded-2xl border border-cream bg-cream/30">
            <div className="bg-cream/50 px-4 py-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-primary/70">Demo accounts (password 123456)</h4>
            </div>
            <div className="space-y-2 p-4 text-xs leading-relaxed text-primary/80">
              {role === "student" ? (
                <>
                  <div className="flex justify-between"><span className="font-medium">RIS-2026-001</span><span className="text-brand">fees due soon (popup)</span></div>
                  <div className="flex justify-between"><span className="font-medium">RIS-2026-002</span><span className="text-destructive/80">fees overdue (account locked)</span></div>
                </>
              ) : (
                <>
                  <div className="flex justify-between"><span className="font-medium">EMP-000</span><span>Managing Director</span></div>
                  <div className="flex justify-between"><span className="font-medium">EMP-002</span><span>HR & Admin Manager</span></div>
                  <div className="flex justify-between"><span className="font-medium">EMP-001</span><span>Class Teacher</span></div>
                  <div className="flex justify-between"><span className="font-medium">EMP-014</span><span>Accounts Officer</span></div>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
