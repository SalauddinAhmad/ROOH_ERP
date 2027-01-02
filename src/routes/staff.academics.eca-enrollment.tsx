import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import {
  AcademicsPage,
  PickFirst,
  StudentChips,
  useClassPicker,
  useClassStudents,
} from "@/components/app/academics-ui";
import {
  ConfirmBox,
  Field,
  FilterSelect,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { CURRENT_SESSION } from "@/lib/student-store";
import { spr, useSpr } from "@/lib/spr-client";

export const Route = createFileRoute("/staff/academics/eca-enrollment")({
  head: () => ({
    meta: [{ title: "ECA Enrollment — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: EcaEnrollPage,
});
const clubSchema = z.object({ name: v.req(60), confirm: confirmSchema });

function EcaEnrollPage() {
  const clubs = useSpr((s) => s.clubs);
  const allMembers = useSpr((s) => s.members);
  const members = allMembers.filter((m) => m.session === CURRENT_SESSION);
  const [club, setClub] = useState(""),
    [sel, setSel] = useState<string[]>([]),
    [key, setKey] = useState(0);
  const pick = useClassPicker();
  const students = useClassStudents(pick.cls, pick.sec);
  const clubId = clubs.find((c) => c.name === club)?.id ?? "";
  const already = new Set(members.filter((m) => m.clubId === clubId).map((m) => m.studentId));
  const addClub = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(clubSchema, e.currentTarget);
    if (!d) return;
    const err = await spr.addClub(d.name);
    if (err) return void toast.error(err);
    toast.success("Club added");
    setKey((k) => k + 1);
  };
  const enroll = async () => {
    if (!clubId) return void toast.error("Choose a club");
    if (!sel.length) return void toast.error("Pick students");
    const res = await spr.enroll(clubId, sel, CURRENT_SESSION);
    if ("error" in res) return void toast.error(res.error);
    const n = res.added;
    toast.success(n ? `${n} students enrolled in ${club}` : "Already enrolled");
    setSel([]);
  };
  return (
    <AcademicsPage title="ECA Enrollment" subtitle="Create clubs and enroll students.">
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Add club">
          <form key={key} onSubmit={addClub} noValidate className="space-y-4">
            <Field label="Club Name" name="name" required placeholder="e.g. Robotics Club" />
            <ConfirmBox />
            <SubmitBtn>Add</SubmitBtn>
          </form>
          <div className="mt-5 flex flex-wrap gap-2">
            {clubs.map((c) => (
              <Pill key={c.id} tone="brand">
                {c.name} · {members.filter((m) => m.clubId === c.id && m.active).length}
              </Pill>
            ))}
          </div>
        </Card>
        <Card title="Enroll students" className="lg:col-span-2">
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <FilterSelect
                value={club}
                onChange={setClub}
                options={clubs.map((c) => c.name)}
                placeholder="Select club"
              />
            </div>
            {pick.ui}
            {!pick.ready ? (
              <PickFirst />
            ) : (
              <StudentChips
                students={students.filter((s) => !already.has(s.id))}
                selected={sel}
                onToggle={(id) =>
                  setSel((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
                }
              />
            )}
            <button
              type="button"
              onClick={enroll}
              className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
            >
              Enroll {sel.length || ""}
            </button>
          </div>
        </Card>
      </div>
    </AcademicsPage>
  );
}
