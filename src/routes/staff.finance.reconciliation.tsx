import { createFileRoute } from "@tanstack/react-router";
import { ReconciliationPage } from "@/components/app/finance-close-ui";
export const Route = createFileRoute("/staff/finance/reconciliation")({
  head: () => ({
    meta: [
      { title: "Cash & Bank Reconciliation — ROOH ERP" },
      {
        name: "description",
        content: "Match cash counts and bank statements with approved ROOH account balances.",
      },
      { property: "og:title", content: "Cash & Bank Reconciliation — ROOH ERP" },
      {
        property: "og:description",
        content: "Match cash counts and bank statements with approved ROOH account balances.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ReconciliationPage,
});
