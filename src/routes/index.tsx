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

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-hero p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <Brand light className="h-14" />
        <div className="max-w-md">
          <h1 className="text-4xl font-bold leading-tight">One place for the whole school day.</h1>
          <p className="mt-4 text-primary-foreground/75">Students and guardians follow progress and fees. Staff manage daily tasks, forms and performance.</p>
          <div className="mt-10 grid gap-4">
            {[
              [ShieldCheck, "Private, separate login for every student and employee"],
              [Smartphone, "Works like an app on your phone"],
              [Wallet, "Clear fee status, due dates and receipts"],
            ].map(([Icon, t], i) => {
              const I = Icon as typeof ShieldCheck;
              return (
                <div key={i} className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-primary-foreground/10"><I className="size-5 text-brand" /></span>
                  <span className="text-sm">{t as string}</span>
                </div>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-primary-foreground/50">Knowledge · Character · Future</p>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-brand/20 blur-3xl" />
      </aside>

      <main className="flex min-h-screen flex-col px-6 pt-12 pb-8 sm:px-10 lg:justify-center lg:px-20">
        <div className="lg:hidden"><Brand className="h-12" /></div>
        <div className="mx-auto mt-10 w-full max-w-sm lg:mt-0">
          <h2 className="text-2xl font-bold text-primary">Welcome back</h2>
          <p className="mt-1 text-sm text-muted-foreground">Sign in with the ID given by the school.</p>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {([["student", "Student", GraduationCap], ["staff", "Staff", BriefcaseBusiness]] as const).map(([r, l, I]) => (
              <button key={r} type="button" onClick={() => { setRole(r); setErr(""); }} className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition ${role === r ? "bg-card text-primary shadow-soft" : "text-muted-foreground"}`}>
                <I className="size-4" /> {l}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="sid">{role === "student" ? "Student ID" : "Employee ID"}</Label>
              <div className="relative">
                <User className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="sid" value={id} onChange={(e) => setId(e.target.value)} placeholder={role === "student" ? "RIS-2026-001" : "EMP-001"} className="h-12 rounded-xl pl-10" autoComplete="username" />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pw">Password</Label>
              <div className="relative">
                <Lock className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="pw" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••" className="h-12 rounded-xl pr-11 pl-10" autoComplete="current-password" />
                <button type="button" onClick={() => setShow(!show)} className="absolute top-1/2 right-3 -translate-y-1/2 p-1 text-muted-foreground" aria-label="Show password">
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            {err && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>}
            <Button type="submit" className="h-12 w-full rounded-xl bg-brand text-base font-semibold text-brand-foreground hover:bg-brand/90">Sign in</Button>
          </form>
          <div className="mt-8 rounded-xl border border-dashed bg-card p-4 text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">Demo accounts (password 123456)</p>
            {role === "student" ? (
              <><p className="mt-1">RIS-2026-001 — fees due soon (popup)</p><p>RIS-2026-002 — fees overdue (account locked)</p></>
            ) : (
              <><p className="mt-1">EMP-000 — Managing Director (Super Admin)</p><p>EMP-002 — HR & Admin Manager</p><p>EMP-001 — Class Teacher</p><p>EMP-014 — Accounts Officer</p></>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
