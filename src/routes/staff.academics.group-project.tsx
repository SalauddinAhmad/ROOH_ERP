import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Users } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import {
  AcademicsPage,
  PickFirst,
  StudentChips,
  useClassPicker,
  useClassStudents,
  useSubjects,
} from "@/components/app/academics-ui";
import {
  ConfirmBox,
  Field,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { fullName } from "@/lib/student-store";
import { removeGroup, sendGroup, useClassGroups } from "@/lib/academic-class-work-client";

export const Route = createFileRoute("/staff/academics/group-project")({
  head: () => ({
    meta: [{ title: "Group Project — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: GroupPage,
});
const schema = z.object({
  name: v.req(60),
  subject: v.req(60),
  topic: v.req(160),
  confirm: confirmSchema,
});

function GroupPage() {
  const pick = useClassPicker();
  const students = useClassStudents(pick.cls, pick.sec);
  const subjects = useSubjects(pick.cls);
  const { rows: groups, reload } = useClassGroups(pick.cls, pick.sec);
  const [members, setMembers] = useState<string[]>([]),
    [key, setKey] = useState(0),
    [editId, setEditId] = useState("");
  const editing = groups.find((g) => g.id === editId);
  const cancel = () => {
    setEditId("");
    setMembers([]);
    setKey((k) => k + 1);
  };
  const name = (id: string) => {
    const s = students.find((x) => x.id === id);
    return s ? fullName(s) : id;
  };
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (members.length < 2) return void toast.error("Pick at least 2 students");
    const res = await sendGroup({
      ...d,
      className: pick.cls,
      section: pick.sec,
      members,
      ...(editing ? { id: editing.id } : {}),
    });
    if (!res.ok) return void toast.error(res.message);
    toast.success(editing ? "Group updated" : "Group added");
    cancel();
    reload();
  };
  return (
    <AcademicsPage title="Group Project" subtitle="Make project groups inside a class.">
      <Card>{pick.ui}</Card>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card title={editing ? "Edit group" : "Add group"} className="lg:col-span-3">
            <form key={`${key}-${editId}`} onSubmit={save} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field
                  label="Group name"
                  name="name"
                  required
                  placeholder="e.g. Team Falcon"
                  defaultValue={editing?.name}
                />
                <SelectField
                  label="Subject"
                  name="subject"
                  required
                  options={subjects}
                  defaultValue={editing?.subject}
                />
                <Field label="Project topic" name="topic" required defaultValue={editing?.topic} />
              </div>
              <p className="text-sm font-medium">Members ({members.length})</p>
              <StudentChips
                students={students}
                selected={members}
                onToggle={(id) =>
                  setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
                }
              />
              <ConfirmBox />
              <div className="flex gap-2">
                <SubmitBtn>{editing ? "Save changes" : "Add Group"}</SubmitBtn>
                {editing && <GhostBtn onClick={cancel}>Cancel</GhostBtn>}
              </div>
            </form>
          </Card>
          <div className="space-y-3 lg:col-span-2">
            {!groups.length && (
              <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
                No groups yet.
              </p>
            )}
            {groups.map((g) => (
              <Card
                key={g.id}
                title={g.name}
                action={
                  <div className="flex gap-1">
                    <GhostBtn
                      onClick={() => {
                        setEditId(g.id);
                        setMembers([...g.members]);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Edit
                    </GhostBtn>
                    <GhostBtn
                      tone="danger"
                      onClick={async () => {
                        if (!confirm(`Remove group "${g.name}"?`)) return;
                        const res = await removeGroup(g.id);
                        if (!res.ok) return void toast.error(res.message);
                        if (editId === g.id) cancel();
                        toast.success("Group removed");
                        reload();
                      }}
                    >
                      Remove
                    </GhostBtn>
                  </div>
                }
              >
                <div className="mb-2 flex flex-wrap gap-2">
                  <Pill tone="brand">{g.subject}</Pill>
                  <Pill>
                    <Users className="inline size-3" /> {g.members.length}
                  </Pill>
                </div>
                <p className="mb-2 text-sm text-muted-foreground">{g.topic}</p>
                <div className="flex flex-wrap gap-1.5">
                  {g.members.map((m) => (
                    <span key={m} className="rounded-full bg-muted px-2.5 py-1 text-xs">
                      {name(m)}
                    </span>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </AcademicsPage>
  );
}
