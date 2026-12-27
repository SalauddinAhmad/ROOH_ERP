import { createFileRoute } from "@tanstack/react-router";
import { IncomeEntryPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/student-income")({
  head: () => ({
    meta: [{ title: "Student Income — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <IncomeEntryPage kind="Student" />,
});
