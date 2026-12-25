import { createFileRoute } from "@tanstack/react-router";
import { IncomeHeadsPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/income-heads")({
  head: () => ({
    meta: [{ title: "Income Head — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <IncomeHeadsPage />,
});
