import { createFileRoute } from "@tanstack/react-router";
import { MonthInputTable } from "@/components/app/hr-month-input";

export const Route = createFileRoute("/staff/hr/adjustments")({
  head: () => ({
    meta: [{ title: "Adjustment & Overtime — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <MonthInputTable
      title="Adjustment & Overtime"
      subtitle="One-off additions, deductions and festival bonus for the month."
      field="adjustment"
      label="Adjustment"
    />
  ),
});
