import { createFileRoute } from "@tanstack/react-router";
import { MonthInputTable } from "@/components/app/hr-month-input";

export const Route = createFileRoute("/staff/hr/overtime")({
  head: () => ({
    meta: [{ title: "Overtime Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <MonthInputTable
      title="Overtime Management"
      subtitle="Approved overtime hours per employee for the month (paid at the overtime rate)."
      field="overtime"
      label="Overtime hours"
    />
  ),
});
