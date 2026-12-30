import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  ConfirmBox,
  DataTable,
  Field,
  GhostBtn,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { students, useStudents } from "@/lib/student-store";

export const Route = createFileRoute("/staff/students/houses")({
  head: () => ({
    meta: [{ title: "Student House — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: HousesPage,
});
const schema = z.object({ name: v.req(40), confirm: confirmSchema });

function HousesPage() {
  const houses = useStudents((s) => s.houses);
  const all = useStudents((s) => s.students);
  const [key, setKey] = useState(0);
  const houseDone = (err: string | null) => {
    if (err) toast.error(err);
  };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = await students.addHouse(d.name);
    if (err) return void toast.error(err);
    toast.success("House added — waiting for approval");
    setKey((k) => k + 1);
  };
  return (
    <StudentsPage
      title="Student House"
      subtitle="Houses must be approved before students can be placed in them."
    >
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Add house">
          <form key={key} onSubmit={add} className="space-y-4" noValidate>
            <Field label="House" name="name" required />
            <ConfirmBox />
            <SubmitBtn>Add</SubmitBtn>
          </form>
        </Card>
        <Card title="Houses" className="lg:col-span-2">
          <DataTable
            rowKey={(r) => r.id}
            rows={houses}
            cols={[
              { label: "House Name", cell: (r) => r.name, primary: true },
              {
                label: "Students",
                cell: (r) => all.filter((s) => s.status === "Active" && s.house === r.name).length,
              },
              {
                label: "Approval Status",
                cell: (r) => (
                  <Pill tone={r.approved ? "success" : "neutral"}>
                    {r.approved ? "Approved" : "Pending"}
                  </Pill>
                ),
              },
              {
                label: "Action",
                cell: (r) => (
                  <div className="flex gap-2">
                    {!r.approved && (
                      <GhostBtn
                        tone="success"
                        onClick={() => void students.approveHouse(r.id).then(houseDone)}
                      >
                        Approve
                      </GhostBtn>
                    )}
                    <GhostBtn
                      tone="danger"
                      onClick={() => {
                        if (all.some((s) => s.house === r.name))
                          toast.error("Students are in this house");
                        else void students.removeHouse(r.id).then(houseDone);
                      }}
                    >
                      Remove
                    </GhostBtn>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </StudentsPage>
  );
}
