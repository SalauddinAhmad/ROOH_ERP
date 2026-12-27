import { createFileRoute } from "@tanstack/react-router";
import { ExpenseHeadsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/expense-heads")({
  head: () => ({
    meta: [{ title: "Expense Head — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <ExpenseHeadsPage />,
});
