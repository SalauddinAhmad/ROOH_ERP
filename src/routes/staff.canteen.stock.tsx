import { createFileRoute } from "@tanstack/react-router";
import { CanteenStockPage } from "@/components/app/canteen-ui";
export const Route = createFileRoute("/staff/canteen/stock")({
  head: () => ({
    meta: [
      { title: "Stock Movements — ROOH Canteen" },
      {
        name: "description",
        content: "ROOH school canteen stock movements, ID-linked payments and stock records.",
      },
      { property: "og:title", content: "Stock Movements — ROOH Canteen" },
      {
        property: "og:description",
        content: "School canteen operations at ROOH International School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CanteenStockPage,
});
