import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import {
  ConfirmBox,
  Field,
  FilterSelect,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  inputCls,
  parseForm,
  v,
} from "@/components/app/forms";
import { DEPARTMENTS, type AgendaItem } from "@/lib/academic-store";
import { academicSetup, useAcademics } from "@/lib/academic-setup-client";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/meetings")({
  head: () => ({
    meta: [{ title: "Weekly Meeting — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: MeetingsPage,
});
const schema = z.object({
  department: v.oneOf(DEPARTMENTS),
  title: v.req(120),
  date: v.date(),
  confirm: confirmSchema,
});
const blank = (): AgendaItem => ({ agenda: "", outcome: "", assignee: "" });

function MeetingsPage() {
  const all = useAcademics((s) => s.meetings);
  const [dept, setDept] = useState(""),
    [month, setMonth] = useState(today().slice(0, 7));
  const [items, setItems] = useState<AgendaItem[]>([blank()]),
    [key, setKey] = useState(0),
    [editId, setEditId] = useState("");
  const editing = all.find((m) => m.id === editId);
  const startEdit = (id: string) => {
    const m = all.find((x) => x.id === id);
    if (!m) return;
    setEditId(id);
    setItems(m.items.map((i) => ({ ...i })));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const cancel = () => {
    setEditId("");
    setItems([blank()]);
    setKey((k) => k + 1);
  };
  const list = all
    .filter((m) => (!dept || m.department === dept) && (!month || m.date.startsWith(month)))
    .sort((a, b) => b.date.localeCompare(a.date));
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const clean = items
      .map((i) => ({
        agenda: i.agenda.trim().slice(0, 200),
        outcome: i.outcome.trim().slice(0, 300),
        assignee: i.assignee.trim().slice(0, 80),
      }))
      .filter((i) => i.agenda);
    if (!clean.length) return void toast.error("Add at least one agenda point");
    if (editId && !editing) return void toast.error("Meeting not found");
    const err = await academicSetup.saveMeeting({
      department: d.department,
      title: d.title,
      date: d.date,
      items: clean,
      ...(editId ? { id: editId } : {}),
    });
    if (err) return void toast.error(err);
    toast.success(editId ? "Meeting updated" : "Meeting assigned");
    cancel();
  };
  const upd = (i: number, f: keyof AgendaItem, val: string) =>
    setItems((xs) => xs.map((x, j) => (j === i ? { ...x, [f]: val } : x)));
  return (
    <AcademicsPage
      title="Weekly Meeting"
      subtitle="Department meetings, agenda, decisions and who does what."
    >
      <div className="grid gap-5 lg:grid-cols-5">
        <Card title={editing ? "Edit meeting" : "Assign meeting"} className="lg:col-span-2">
          <form key={`${key}-${editId}`} onSubmit={save} noValidate className="space-y-4">
            <SelectField
              label="Department"
              name="department"
              required
              options={DEPARTMENTS}
              defaultValue={editing?.department}
            />
            <Field label="Meeting title" name="title" required defaultValue={editing?.title} />
            <Field
              label="Meeting date"
              name="date"
              type="date"
              required
              defaultValue={editing?.date ?? today()}
            />
            <div className="space-y-3">
              <p className="text-sm font-medium">Agenda</p>
              {items.map((it, i) => (
                <div key={i} className="space-y-2 rounded-2xl border bg-muted/40 p-3">
                  <div className="flex items-center gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-brand-foreground">
                      {i + 1}
                    </span>
                    <input
                      value={it.agenda}
                      onChange={(e) => upd(i, "agenda", e.target.value)}
                      placeholder="Agenda point"
                      maxLength={200}
                      className={inputCls}
                    />
                    {items.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove point"
                        onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}
                        className="text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                  <input
                    value={it.outcome}
                    onChange={(e) => upd(i, "outcome", e.target.value)}
                    placeholder="Outcome / decision"
                    maxLength={300}
                    className={inputCls}
                  />
                  <input
                    value={it.assignee}
                    onChange={(e) => upd(i, "assignee", e.target.value)}
                    placeholder="Assigned to"
                    maxLength={80}
                    className={inputCls}
                  />
                </div>
              ))}
              {items.length < 15 && (
                <GhostBtn onClick={() => setItems((xs) => [...xs, blank()])}>
                  <Plus className="inline size-4" /> Add point
                </GhostBtn>
              )}
            </div>
            <ConfirmBox />
            <div className="flex gap-2">
              <SubmitBtn>{editing ? "Save changes" : "Assign Meeting"}</SubmitBtn>
              {editing && <GhostBtn onClick={cancel}>Cancel</GhostBtn>}
            </div>
          </form>
        </Card>
        <div className="space-y-4 lg:col-span-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <FilterSelect
              value={dept}
              onChange={setDept}
              options={DEPARTMENTS}
              placeholder="All departments"
            />
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label="Month"
              className={inputCls}
            />
          </div>
          {!list.length && (
            <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
              No meetings this month.
            </p>
          )}
          {list.map((m) => (
            <Card
              key={m.id}
              title={m.title}
              action={
                <div className="flex gap-1">
                  <GhostBtn onClick={() => startEdit(m.id)}>Edit</GhostBtn>
                  <GhostBtn
                    tone="danger"
                    onClick={async () => {
                      if (!confirm(`Delete meeting "${m.title}"?`)) return;
                      const err = await academicSetup.removeMeeting(m.id);
                      if (err) return void toast.error(err);
                      if (editId === m.id) cancel();
                      toast.success("Meeting deleted");
                    }}
                  >
                    Delete
                  </GhostBtn>
                </div>
              }
            >
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <CalendarDays className="size-4" />
                {fmtDate(m.date)}
                <Pill tone="brand">{m.department}</Pill>
              </div>
              <ol className="space-y-2">
                {m.items.map((it, i) => (
                  <li
                    key={i}
                    className="grid gap-1 rounded-2xl border-l-4 border-brand bg-muted/40 px-4 py-2 text-sm sm:grid-cols-3"
                  >
                    <span className="font-semibold text-primary">
                      {i + 1}. {it.agenda}
                    </span>
                    <span>{it.outcome || "—"}</span>
                    <span className="text-muted-foreground">{it.assignee || "—"}</span>
                  </li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
      </div>
    </AcademicsPage>
  );
}
