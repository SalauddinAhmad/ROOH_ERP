import { createFileRoute } from "@tanstack/react-router";
import { ApprovePage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/approve-expense")({
  head: () => ({
    meta: [{ title: "Approve Expense — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <ApprovePage kind="expenses" />,
});
