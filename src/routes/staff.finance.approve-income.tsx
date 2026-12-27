import { createFileRoute } from "@tanstack/react-router";
import { ApprovePage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/approve-income")({
  head: () => ({
    meta: [{ title: "Approve Income — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <ApprovePage kind="incomes" />,
});
