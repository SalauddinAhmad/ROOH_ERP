import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { DateField } from "@/components/app/DateField";
import {
  AcademicsPage,
  PickFirst,
  useClassPicker,
  useTeacherName,
  useTeachers,
} from "@/components/app/academics-ui";
import {
  ConfirmBox,
  DataTable,
  FilterSelect,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { TERMS, classKey, dayOf, type Term } from "@/lib/academic-store";
import { academicSetup, useAcademics } from "@/lib/academic-setup-client";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/substitute")({
  head: () => ({
    meta: [{ title: "Substitute Teacher — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SubstitutePage,
});
const schema = z.object({
  date: v.date(),
  period: z.coerce.number().int().min(1, "must be selected"),
  substituteId: v.req(30),
  confirm: confirmSchema,
});

function SubstitutePage() {
  const pick = useClassPicker();
  const [term, setTerm] = useState<string>(TERMS[0]),
    [date, setDate] = useState(today()),
    [key, setKey] = useState(0);
  const periods = useAcademics((s) => s.periods);
  const routine = useAcademics((s) => s.routine[classKey(pick.cls, pick.sec)]);
  const list = useAcademics((s) => s.substitutes)
    .filter((x) => !pick.cls || x.className === pick.cls)
    .sort((a, b) => b.date.localeCompare(a.date) || a.period - b.period);
  const teachers = useTeachers(),
    tName = useTeacherName();
  const day = dayOf(date);
  const slots = day ? (routine?.[day] ?? []) : [];
  const opts = periods.map((p, i) => ({
    value: String(p.no),
    label: `${p.no}. ${p.start}–${p.end} · ${slots[i]?.subject || "Free"}${slots[i]?.teacherId ? ` (${tName(slots[i]!.teacherId)})` : ""}`,
  }));
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (!dayOf(d.date)) return void toast.error("That day is a weekend");
    const err = await academicSetup.saveSubstitute({
      date: d.date,
      term: term as Term,
      className: pick.cls,
      section: pick.sec,
      period: d.period,
      substituteId: d.substituteId,
    });
    if (err) return void toast.error(err);
    toast.success("Substitute assigned");
    setKey((k) => k + 1);
  };
  return (
    <AcademicsPage
      title="Substitute Teacher"
      subtitle="Cover a period when the regular teacher is away."
    >
      <Card>
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <FilterSelect
              value={term}
              onChange={setTerm}
              options={TERMS}
              placeholder="Select term"
            />
          </div>
          {pick.ui}
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Assign substitute">
          {!pick.ready ? (
            <PickFirst />
          ) : (
            <form key={key} onSubmit={save} noValidate className="space-y-4">
              <DateField label="Date" name="date" required value={date} onChange={setDate} />
              <SelectField label="Day · Period · Subject" name="period" required options={opts} />
              <SelectField
                label="Substitute teacher"
                name="substituteId"
                required
                options={teachers}
              />
              <ConfirmBox />
              <SubmitBtn>Submit</SubmitBtn>
            </form>
          )}
        </Card>
        <Card title={`Substitutions (${list.length})`} className="lg:col-span-2">
          <DataTable
            rowKey={(r) => r.id}
            rows={list}
            cols={[
              { label: "Date", cell: (r) => fmtDate(r.date) },
              {
                label: "Class",
                cell: (r) => (
                  <b className="text-primary">
                    {r.className} - {r.section} · P{r.period}
                  </b>
                ),
                primary: true,
              },
              { label: "Subject", cell: (r) => r.subject || "—" },
              { label: "Teacher", cell: (r) => tName(r.teacherId) },
              {
                label: "Substitute",
                cell: (r) =>
                  r.status === "Done" ? (
                    tName(r.substituteId)
                  ) : (
                    <select
                      aria-label="Change substitute"
                      value={r.substituteId}
                      className="h-9 rounded-xl border bg-background px-2 text-sm"
                      onChange={async (e) => {
                        const err = await academicSetup.saveSubstitute({
                          ...r,
                          substituteId: e.target.value,
                        });
                        if (err) toast.error(err);
                        else toast.success("Substitute changed");
                      }}
                    >
                      {teachers.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  ),
              },
              {
                label: "Status",
                cell: (r) => (
                  <Pill tone={r.status === "Done" ? "success" : "brand"}>{r.status}</Pill>
                ),
              },
              {
                label: "Action",
                cell: (r) => (
                  <div className="flex gap-1">
                    {r.status !== "Done" && (
                      <GhostBtn
                        tone="success"
                        onClick={async () => {
                          const err = await academicSetup.markSubstitute(r.id);
                          if (err) toast.error(err);
                        }}
                      >
                        Done
                      </GhostBtn>
                    )}
                    {r.status !== "Done" && (
                      <GhostBtn
                        tone="danger"
                        onClick={async () => {
                          if (
                            !confirm(
                              `Delete substitution for ${r.className} - ${r.section} period ${r.period}?`,
                            )
                          )
                            return;
                          const err = await academicSetup.removeSubstitute(r.id);
                          if (err) toast.error(err);
                          else toast.success("Substitution deleted");
                        }}
                      >
                        Delete
                      </GhostBtn>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </AcademicsPage>
  );
}
