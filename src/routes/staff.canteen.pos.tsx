import { createFileRoute } from "@tanstack/react-router";
import { CanteenPosPage } from "@/components/app/canteen-ui";
export const Route = createFileRoute("/staff/canteen/pos")({
  head: () => ({
    meta: [
      { title: "Point of Sale — ROOH Canteen" },
      {
        name: "description",
        content: "ROOH school canteen point of sale, ID-linked payments and stock records.",
      },
      { property: "og:title", content: "Point of Sale — ROOH Canteen" },
      {
        property: "og:description",
        content: "School canteen operations at ROOH International School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CanteenPosPage,
});
