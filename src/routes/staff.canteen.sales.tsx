import { createFileRoute } from "@tanstack/react-router";
import { CanteenSalesPage } from "@/components/app/canteen-ui";
export const Route = createFileRoute("/staff/canteen/sales")({
  head: () => ({
    meta: [
      { title: "Sales & Refunds — ROOH Canteen" },
      {
        name: "description",
        content: "ROOH school canteen sales & refunds, ID-linked payments and stock records.",
      },
      { property: "og:title", content: "Sales & Refunds — ROOH Canteen" },
      {
        property: "og:description",
        content: "School canteen operations at ROOH International School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CanteenSalesPage,
});
