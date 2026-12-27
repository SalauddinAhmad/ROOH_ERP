import { createFileRoute } from "@tanstack/react-router";
import { CanteenItemsPage } from "@/components/app/canteen-ui";
export const Route = createFileRoute("/staff/canteen/items")({
  head: () => ({
    meta: [
      { title: "Menu Items — ROOH Canteen" },
      {
        name: "description",
        content: "ROOH school canteen menu items, ID-linked payments and stock records.",
      },
      { property: "og:title", content: "Menu Items — ROOH Canteen" },
      {
        property: "og:description",
        content: "School canteen operations at ROOH International School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CanteenItemsPage,
});
