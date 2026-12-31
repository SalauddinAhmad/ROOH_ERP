import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import {
  CampusSelect,
  ConfirmBox,
  DataTable,
  Field,
  FilterSelect,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { CLASSES, CURRENT_SESSION, SESSIONS } from "@/lib/student-store";
import { academics, schoolTypeOf, useAcademics } from "@/lib/academic-store";
import { blockedByServerUse } from "@/lib/academic-usage-client";

export const Route = createFileRoute("/staff/academics/class-sections")({
  head: () => ({
    meta: [{ title: "Class & Section — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ClassSectionsPage,
});

const schema = z.object({
  session: v.oneOf(SESSIONS),
  campus: v.req(60),
  className: v.oneOf(CLASSES),
  section: z
    .string()
    .trim()
    .min(1, "is required")
    .max(10, "must be 10 characters or less")
    .regex(/^[A-Za-z0-9 -]+$/, "letters and numbers only"),
  order: z.coerce.number().int().min(1, "must be 1 or more").max(30, "must be 30 or less"),
  confirm: confirmSchema,
});

function ClassSectionsPage() {
  const rows = useAcademics((s) => s.sections);
  const [session, setSession] = useState<string>(CURRENT_SESSION);
  const [key, setKey] = useState(0);
  const list = rows
    .filter((r) => !session || r.session === session)
    .sort((a, b) => a.order - b.order || a.section.localeCompare(b.section));
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = academics.addSection({
      session: d.session,
      campus: d.campus,
      schoolType: schoolTypeOf(d.className),
      className: d.className,
      section: d.section.toUpperCase(),
      order: d.order,
    });
    if (err) return void toast.error(err);
    toast.success("Class & section added — waiting for approval");
    setKey((k) => k + 1);
  };
  return (
    <AcademicsPage
      title="Class & Section"
      subtitle="Classes and sections for each session and campus."
    >
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Add class & section">
          <form key={key} onSubmit={add} noValidate className="space-y-4">
            <SelectField
              label="Session"
              name="session"
              required
              options={SESSIONS}
              defaultValue={CURRENT_SESSION}
            />
            <CampusSelect />
            <SelectField label="Class" name="className" required options={CLASSES} />
            <Field label="Section" name="section" required placeholder="e.g. A" />
            <Field
              label="Class order"
              name="order"
              type="number"
              min={1}
              max={30}
              required
              defaultValue={1}
            />
            <p className="text-xs text-muted-foreground">
              School type is set automatically: PG, Nursery, KG are Early Years.
            </p>
            <ConfirmBox />
            <SubmitBtn>Add</SubmitBtn>
          </form>
        </Card>
        <Card
          title={`Classes (${list.length})`}
          className="lg:col-span-2"
          action={
            <FilterSelect
              value={session}
              onChange={setSession}
              options={SESSIONS}
              placeholder="All sessions"
            />
          }
        >
          <DataTable
            rowKey={(r) => r.id}
            rows={list}
            cols={[
              {
                label: "Class",
                cell: (r) => <b className="text-primary">{r.className}</b>,
                primary: true,
              },
              { label: "Section", cell: (r) => r.section },
              { label: "School Type", cell: (r) => r.schoolType },
              { label: "Campus", cell: (r) => r.campus },
              {
                label: "Order",
                cell: (r) => (
                  <input
                    key={`${r.id}-${r.order}`}
                    aria-label="Class order"
                    type="number"
                    min={1}
                    max={30}
                    defaultValue={r.order}
                    className="h-9 w-16 rounded-xl border bg-background px-2 text-sm"
                    onBlur={(e) => {
                      const n = Number(e.target.value);
                      if (n === r.order) return;
                      const err = academics.setSectionOrder(r.id, n);
                      if (err) {
                        toast.error(err);
                        e.target.value = String(r.order);
                      } else toast.success("Order updated");
                    }}
                  />
                ),
              },
              {
                label: "Status",
                cell: (r) => (
                  <Pill tone={r.approved ? "success" : "brand"}>
                    {r.approved ? "Approved" : "Pending"}
                  </Pill>
                ),
              },
              {
                label: "Action",
                cell: (r) => (
                  <div className="flex gap-1">
                    {!r.approved && (
                      <GhostBtn tone="success" onClick={() => academics.approveSection(r.id)}>
                        Approve
                      </GhostBtn>
                    )}
                    <GhostBtn
                      tone="danger"
                      onClick={async () => {
                        if (!confirm(`Delete ${r.className} - ${r.section}?`)) return;
                        const serverBlock = await blockedByServerUse(
                          { className: r.className, section: r.section },
                          "cannot delete",
                        );
                        const err = academics.removeSection(r.id, serverBlock);
                        if (err) toast.error(err);
                        else toast.success("Class & section deleted");
                      }}
                    >
                      Delete
                    </GhostBtn>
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
