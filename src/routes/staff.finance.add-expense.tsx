import { createFileRoute } from "@tanstack/react-router";
import { AddExpensePage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/add-expense")({
  head: () => ({
    meta: [{ title: "Add Expense — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <AddExpensePage />,
});
