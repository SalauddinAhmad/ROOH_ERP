import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Lock, User, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { findStudent } from "@/lib/portal-data";
import { saveSession } from "@/lib/session";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Student Portal Sign In — ROOH International School" },
      { name: "description", content: "Sign in to the ROOH School student portal to see class, attendance, results and fees." },
      { property: "og:title", content: "Student Portal — ROOH International School" },
      { property: "og:description", content: "Class, attendance, results and fee details for ROOH School students and guardians." },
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

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const s = findStudent(id, pw);
    if (!s) return setErr("Student ID or password is incorrect.");
    saveSession(s.id);
    navigate({ to: "/portal" });
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-hero p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <Brand light />
        <div className="max-w-md">
          <h1 className="text-4xl font-bold leading-tight">Everything about your child's school day, in one place.</h1>
          <p className="mt-4 text-primary-foreground/75">Class routine, attendance, homework, results and fees — always up to date.</p>
          <div className="mt-10 grid gap-4">
            {[
              [ShieldCheck, "Private, separate login for every student"],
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
        <div className="lg:hidden"><Brand /></div>
        <div className="mx-auto mt-10 w-full max-w-sm lg:mt-0">
          <h2 className="text-2xl font-bold text-primary">Welcome back</h2>
          <p className="mt-1 text-sm text-muted-foreground">Sign in with the student ID given by the school.</p>
          <form onSubmit={submit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="sid">Student ID</Label>
              <div className="relative">
                <User className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="sid" value={id} onChange={(e) => setId(e.target.value)} placeholder="RIS-2026-001" className="h-12 rounded-xl pl-10" autoComplete="username" />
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
            <p className="mt-1">RIS-2026-001 — fees due soon (popup)</p>
            <p>RIS-2026-002 — fees overdue (account locked)</p>
          </div>
        </div>
      </main>
    </div>
  );
}

export function Brand({ light }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`font-serif text-3xl font-bold tracking-tight ${light ? "text-primary-foreground" : "text-primary"}`}>ROOH</span>
      <span className={`border-l pl-3 text-[10px] leading-tight font-semibold tracking-[0.2em] uppercase ${light ? "border-primary-foreground/30 text-primary-foreground/70" : "border-border text-muted-foreground"}`}>International<br />School</span>
    </div>
  );
}
