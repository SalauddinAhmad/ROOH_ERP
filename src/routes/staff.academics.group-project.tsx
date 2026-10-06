import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Users } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage, PickFirst, StudentChips, useClassPicker, useClassStudents, useSubjects } from "@/components/app/academics-ui";
import { ConfirmBox, Field, GhostBtn, SelectField, SubmitBtn, confirmSchema, parseForm, v } from "@/components/app/forms";
import { fullName } from "@/lib/student-store";
import { academics, useAcademics } from "@/lib/academic-store";

export const Route = createFileRoute("/staff/academics/group-project")({
  head: () => ({ meta: [{ title: "Group Project — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: GroupPage,
});
const schema = z.object({ name: v.req(60), subject: v.req(60), topic: v.req(160), confirm: confirmSchema });

function GroupPage() {
  const pick = useClassPicker();
  const students = useClassStudents(pick.cls, pick.sec);
  const subjects = useSubjects(pick.cls);
  const groups = useAcademics((s) => s.groups.filter((g) => g.className === pick.cls && g.section === pick.sec));
  const [members, setMembers] = useState<string[]>([]), [key, setKey] = useState(0);
  const name = (id: string) => { const s = students.find((x) => x.id === id); return s ? fullName(s) : id; };
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget); if (!d) return;
    if (members.length < 2) return void toast.error("Pick at least 2 students");
    const err = academics.saveGroup({ ...d, className: pick.cls, section: pick.sec, members }); if (err) return void toast.error(err);
    toast.success("Group added"); setMembers([]); setKey((k) => k + 1);
  };
  return (
    <AcademicsPage title="Group Project" subtitle="Make project groups inside a class.">
      <Card>{pick.ui}</Card>
      {!pick.ready ? <PickFirst /> : (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card title="Add group" className="lg:col-span-3">
            <form key={key} onSubmit={save} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Group name" name="name" required placeholder="e.g. Team Falcon" />
                <SelectField label="Subject" name="subject" required options={subjects} />
                <Field label="Project topic" name="topic" required />
              </div>
              <p className="text-sm font-medium">Members ({members.length})</p>
              <StudentChips students={students} selected={members} onToggle={(id) => setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))} />
              <ConfirmBox /><SubmitBtn>Add Group</SubmitBtn>
            </form>
          </Card>
          <div className="space-y-3 lg:col-span-2">
            {!groups.length && <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">No groups yet.</p>}
            {groups.map((g) => (
              <Card key={g.id} title={g.name} action={<GhostBtn tone="danger" onClick={() => academics.removeGroup(g.id)}>Remove</GhostBtn>}>
                <div className="mb-2 flex flex-wrap gap-2"><Pill tone="brand">{g.subject}</Pill><Pill><Users className="inline size-3" /> {g.members.length}</Pill></div>
                <p className="mb-2 text-sm text-muted-foreground">{g.topic}</p>
                <div className="flex flex-wrap gap-1.5">{g.members.map((m) => <span key={m} className="rounded-full bg-muted px-2.5 py-1 text-xs">{name(m)}</span>)}</div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </AcademicsPage>
  );
}
