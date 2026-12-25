import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Brand } from "@/components/app/Brand";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { PrintBtn, inputCls } from "@/components/app/forms";
import { fullName, useStudents } from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";
import { printPad } from "@/lib/print-pad";
import { toast } from "sonner";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/students/program-certificate")({
  head: () => ({
    meta: [{ title: "Program Certificate — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ProgramCertPage,
});

function ProgramCertPage() {
  const all = useStudents((s) => s.students.filter((x) => x.status === "Active"));
  const cert = useStudents((s) => s.cert);
  const [id, setId] = useState(""),
    [program, setProgram] = useState("");
  const s = all.find((x) => x.id === id);
  // Plain-text substitution only; rendered as text, never as HTML.
  const body = cert.body
    .replace(/\{name\}/g, s ? fullName(s) : "____")
    .replace(/\{class\}/g, s ? `${s.className}-${s.section}` : "____")
    .replace(/\{program\}/g, program.trim() || "____");
  return (
    <StudentsPage
      title="Program Certificate"
      subtitle="Pick a student and program, then print."
      action={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (!s) return void toast.error("Select a student first");
              printPad({
                title: cert.title,
                subtitle: fmtDate(today()),
                tables: [
                  [
                    ["Student", fullName(s)],
                    ["Student ID", s.id],
                    ["Class", `${s.className}-${s.section}`],
                    ["Program", program.trim() || "—"],
                  ],
                  [["Certificate"], [body]],
                ],
                signatures: [cert.sign1, cert.sign2],
              });
            }}
            className="h-10 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground"
          >
            Print on school pad
          </button>
          <PrintBtn />
        </div>
      }
    >
      <div className="print:hidden">
        <Card>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              className={inputCls}
              value={id}
              onChange={(e) => setId(e.target.value)}
              aria-label="Student"
            >
              <option value="">Select student</option>
              {all.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.id} · {fullName(x)}
                </option>
              ))}
            </select>
            <input
              className={inputCls}
              value={program}
              maxLength={80}
              onChange={(e) => setProgram(e.target.value)}
              placeholder="Program (e.g. Annual Qur'an Competition)"
            />
          </div>
          <Link
            to="/staff/students/certificate-settings"
            className="mt-3 inline-block text-xs font-semibold text-brand"
          >
            Change certificate wording
          </Link>
        </Card>
      </div>
      <div className="mx-auto max-w-3xl rounded-2xl border-4 border-double border-brand bg-card p-10 text-center">
        <Brand className="mx-auto h-12" />
        <h2 className="mt-6 text-3xl font-bold text-primary">{cert.title}</h2>
        <p className="mx-auto mt-8 max-w-xl text-lg leading-relaxed whitespace-pre-line">{body}</p>
        <p className="mt-6 text-xs text-muted-foreground">{fmtDate(today())}</p>
        <div className="mt-14 flex justify-between text-sm">
          <span className="border-t px-6 pt-1">{cert.sign1}</span>
          <span className="border-t px-6 pt-1">{cert.sign2}</span>
        </div>
      </div>
    </StudentsPage>
  );
}
