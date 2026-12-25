import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { HRPage, empOptions } from "@/components/app/hr-ui";
import {
  ConfirmBox,
  Field,
  SelectField,
  SubmitBtn,
  TextArea,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { payroll } from "@/lib/payroll-store";

export const Route = createFileRoute("/staff/hr/resign-request")({
  head: () => ({
    meta: [{ title: "Resign Request — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ResignRequest,
});

const schema = z.object({
  empId: v.req(20),
  lastDay: v.date(),
  reason: v.req(1000),
  approverId: v.req(20),
  confirm: confirmSchema,
});

function ResignRequest() {
  const emps = useHR((s) => s.employees);
  const approvers = emps.filter((e) => e.role === "hr_admin" || e.role === "super_admin");
  const [key, setKey] = useState(0);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (d.empId === d.approverId) return void toast.error("The approver must be someone else");
    const err = payroll.requestResign(d);
    if (err) return void toast.error(err);
    toast.success("Resignation submitted to HR");
    setKey((k) => k + 1);
  };
  return (
    <HRPage
      title="Resign Request"
      subtitle="Step 1 of 4: request → management approval → clearance → final settlement (C&B)."
    >
      <Card>
        <form key={key} onSubmit={save} noValidate className="grid max-w-2xl gap-4">
          <SelectField
            label="Employee (Name / ID No)"
            name="empId"
            required
            options={empOptions(emps)}
          />
          <Field label="Last Working Day" name="lastDay" type="date" required />
          <TextArea label="Reason of Resignation" name="reason" required />
          <SelectField
            label="Head of HR (approver)"
            name="approverId"
            required
            options={empOptions(approvers)}
            placeholder="Select Approver"
          />
          <ConfirmBox />
          <SubmitBtn>Create</SubmitBtn>
        </form>
      </Card>
    </HRPage>
  );
}
