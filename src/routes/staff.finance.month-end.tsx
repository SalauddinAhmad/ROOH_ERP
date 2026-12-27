import { createFileRoute } from "@tanstack/react-router";
import { MonthEndPage } from "@/components/app/finance-close-ui";
export const Route = createFileRoute("/staff/finance/month-end")({
  head: () => ({
    meta: [
      { title: "Month-end Closing — ROOH ERP" },
      {
        name: "description",
        content: "Reconcile accounts and close completed accounting periods for ROOH School.",
      },
      { property: "og:title", content: "Month-end Closing — ROOH ERP" },
      {
        property: "og:description",
        content: "Reconcile accounts and close completed accounting periods for ROOH School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MonthEndPage,
});
