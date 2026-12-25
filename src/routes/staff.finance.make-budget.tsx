import { createFileRoute } from "@tanstack/react-router";
import { MakeBudgetPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/make-budget")({
  head: () => ({
    meta: [{ title: "Make Budget — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <MakeBudgetPage />,
});
