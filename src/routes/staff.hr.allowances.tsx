import { createFileRoute } from "@tanstack/react-router";
import { ProfileTable } from "@/components/app/hr-profile";

export const Route = createFileRoute("/staff/hr/allowances")({
  head: () => ({
    meta: [{ title: "Allowance Management — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => (
    <ProfileTable
      title="Allowance Management"
      subtitle="Basic %, monthly allowance and fixed deductions (lunch, loan, other). The gross salary itself changes only in Salary Management."
      showGross
      cols={[
        { key: "basicPct", label: "Basic (%)", kind: "pct" },
        { key: "allowance", label: "Allowance (৳)", kind: "money" },
        { key: "lunch", label: "Lunch (৳)", kind: "money" },
        { key: "loan", label: "Loan adjust (৳)", kind: "money" },
        { key: "otherDeduction", label: "Other deduct (৳)", kind: "money" },
      ]}
    />
  ),
});
