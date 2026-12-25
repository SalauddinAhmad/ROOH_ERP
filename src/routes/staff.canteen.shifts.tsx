import { createFileRoute } from "@tanstack/react-router";
import { CanteenShiftsPage } from "@/components/app/canteen-ui";
export const Route = createFileRoute("/staff/canteen/shifts")({
  head: () => ({
    meta: [
      { title: "Cash Shifts — ROOH Canteen" },
      {
        name: "description",
        content: "ROOH school canteen cash shifts, ID-linked payments and stock records.",
      },
      { property: "og:title", content: "Cash Shifts — ROOH Canteen" },
      {
        property: "og:description",
        content: "School canteen operations at ROOH International School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CanteenShiftsPage,
});
