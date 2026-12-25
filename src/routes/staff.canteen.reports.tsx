import { createFileRoute } from "@tanstack/react-router";
import { CanteenReportsPage } from "@/components/app/canteen-ui";
export const Route = createFileRoute("/staff/canteen/reports")({
  head: () => ({
    meta: [
      { title: "Reports — ROOH Canteen" },
      {
        name: "description",
        content: "ROOH school canteen reports, ID-linked payments and stock records.",
      },
      { property: "og:title", content: "Reports — ROOH Canteen" },
      {
        property: "og:description",
        content: "School canteen operations at ROOH International School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CanteenReportsPage,
});
