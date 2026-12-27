import { createFileRoute } from "@tanstack/react-router";
import { PortalCanteenPage } from "@/components/app/canteen-ui";
export const Route = createFileRoute("/portal/canteen")({
  head: () => ({
    meta: [
      { title: "Canteen — ROOH Student Portal" },
      {
        name: "description",
        content: "Your child's canteen wallet balance and food purchase history.",
      },
      { property: "og:title", content: "Canteen — ROOH Student Portal" },
      {
        property: "og:description",
        content: "Student-linked prepaid balance and canteen purchases.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PortalCanteenPage,
});
