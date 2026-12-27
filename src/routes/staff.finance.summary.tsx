import { RequirePerm } from "@/components/app/RequirePerm";
import { createFileRoute } from "@tanstack/react-router";
import { SummaryReportPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/summary")({
  head: () => ({
    meta: [
      { title: "Transaction Summary Report — ROOH ERP" },
      {
        name: "description",
        content: "Transaction Summary Report in the ROOH International School workspace.",
      },
      { property: "og:title", content: "Transaction Summary Report — ROOH ERP" },
      {
        property: "og:description",
        content: "Transaction Summary Report in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequirePerm perm="finance.reports">
      <SummaryReportPage />
    </RequirePerm>
  ),
});
