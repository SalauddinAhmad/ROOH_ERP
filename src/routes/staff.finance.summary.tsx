import { RequirePerm } from "@/components/app/RequirePerm";
import { createFileRoute } from "@tanstack/react-router";
import { SummaryReportPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/summary")({
  head: () => ({ meta: [{ title: "Transaction Summary Report — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <RequirePerm perm="finance.reports"><SummaryReportPage /></RequirePerm>,
});
