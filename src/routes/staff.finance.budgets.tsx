import { createFileRoute } from "@tanstack/react-router";
import { BudgetListPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/budgets")({
  head: () => ({
    meta: [{ title: "Budget List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <BudgetListPage />,
});
