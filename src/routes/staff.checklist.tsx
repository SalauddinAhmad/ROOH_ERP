import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Check, FileUp, MessageSquareText, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Pill, ProgressBar } from "@/components/app/ui";
import { useEmployeeCtx } from "@/components/app/context";
import { useChecklist } from "@/components/app/useChecklist";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/portal-data";
import type { ChecklistItem } from "@/lib/staff-data";
import type { TaskSubmission } from "@/lib/session";

export const Route = createFileRoute("/staff/checklist")({
  head: () => ({ meta: [{ title: "Daily Checklist — ROOH Staff Workspace" }] }),
  component: Checklist,
});

const proofLabel = { check: "Tick", note: "Note", file: "File" } as const;

function Checklist() {
  const e = useEmployeeCtx();
  const { subs, update, doneCount, pct, date } = useChecklist(e);

  return (
    <div className="space-y-5">
      <PageHeader title="Daily checklist" subtitle={fmtDate(date)} />
      <Card>
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">
            {doneCount} of {e.checklist.length} tasks submitted
          </span>
          <span className="font-bold text-primary">{pct}%</span>
        </div>
        <div className="mt-2">
          <ProgressBar value={pct} tone={pct === 100 ? "success" : "brand"} />
        </div>
      </Card>
      <div className="space-y-3">
        {e.checklist.map((c) => (
          <TaskRow key={c.id} item={c} sub={subs[c.id]} onChange={(p) => update(c.id, p)} />
        ))}
      </div>
    </div>
  );
}

function TaskRow({
  item,
  sub,
  onChange,
}: {
  item: ChecklistItem;
  sub?: TaskSubmission | undefined;
  onChange: (p: Partial<TaskSubmission>) => void;
}) {
  const done = !!sub?.done;
  const [note, setNote] = useState(sub?.note ?? "");
  const fileRef = useRef<HTMLInputElement>(null);
  const now = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  const submit = (patch: Partial<TaskSubmission>) => {
    onChange({ ...patch, done: true, submittedAt: now() });
    toast.success("Task submitted");
  };

  return (
    <div
      className={`rounded-3xl border bg-card p-4 shadow-soft transition ${done ? "border-success/40" : ""}`}
    >
      <div className="flex items-start gap-3">
        <button
          onClick={() =>
            item.proof === "check" || done
              ? onChange({ done: !done, submittedAt: done ? undefined : now() })
              : undefined
          }
          className={`grid size-7 shrink-0 place-items-center rounded-lg border-2 transition ${done ? "border-success bg-success text-primary-foreground" : "border-border"} ${item.proof !== "check" && !done ? "cursor-default opacity-60" : ""}`}
          aria-label={done ? "Mark not done" : "Mark done"}
        >
          {done && <Check className="size-4" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`font-medium ${done ? "text-muted-foreground line-through" : ""}`}>
              {item.title}
            </p>
            <Pill
              tone={item.proof === "file" ? "info" : item.proof === "note" ? "brand" : "neutral"}
            >
              {proofLabel[item.proof]}
            </Pill>
          </div>
          {done && sub?.submittedAt && (
            <p className="mt-0.5 text-xs text-success">Submitted at {sub.submittedAt}</p>
          )}

          {item.proof === "note" &&
            (done ? (
              sub?.note && (
                <p className="mt-2 flex gap-2 rounded-xl bg-muted p-3 text-sm">
                  <MessageSquareText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  {sub.note}
                </p>
              )
            ) : (
              <div className="mt-3 space-y-2">
                <Textarea
                  value={note}
                  onChange={(ev) => setNote(ev.target.value)}
                  placeholder="Write a short note about this task…"
                  className="min-h-20 rounded-xl"
                />
                <Button
                  size="sm"
                  disabled={!note.trim()}
                  onClick={() => submit({ note: note.trim() })}
                  className="rounded-lg bg-brand text-brand-foreground hover:bg-brand/90"
                >
                  Submit note
                </Button>
              </div>
            ))}

          {item.proof === "file" && (
            <div className="mt-3">
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                onChange={(ev) => {
                  const f = ev.target.files?.[0];
                  if (f) submit({ fileName: f.name });
                }}
              />
              {done && sub?.fileName ? (
                <div className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm">
                  <Paperclip className="size-4 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{sub.fileName}</span>
                  <button
                    onClick={() => onChange({ done: false, fileName: undefined })}
                    className="p-1 text-muted-foreground"
                    aria-label="Remove file"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-sm text-muted-foreground transition hover:border-brand hover:text-brand"
                >
                  <FileUp className="size-4" /> Upload photo or document
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
