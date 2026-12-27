import { createFileRoute } from "@tanstack/react-router";
import { IncomeEntryPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/general-income")({
  head: () => ({
    meta: [{ title: "General Income — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <IncomeEntryPage kind="General" />,
});
