import { createFileRoute } from "@tanstack/react-router";
import { MonthEndPage } from "@/components/app/finance-close-ui";
export const Route = createFileRoute("/staff/finance/reports")({
  head: () => ({
    meta: [
      { title: "Accounts Reports — ROOH ERP" },
      {
        name: "description",
        content: "Monthly account balances and saved closing reports for ROOH School.",
      },
      { property: "og:title", content: "Accounts Reports — ROOH ERP" },
      {
        property: "og:description",
        content: "Monthly account balances and saved closing reports for ROOH School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <MonthEndPage report />,
});
