import { createFileRoute } from "@tanstack/react-router";
import { DiscountAssignPage } from "@/components/app/discount-recommendation-ui";
export const Route = createFileRoute("/staff/fees/discount-recommendations")({
  head: () => ({
    meta: [
      { title: "Discount Recommendations — ROOH ERP" },
      {
        name: "description",
        content: "Submit student fee discount recommendations for approval at ROOH School.",
      },
      { property: "og:title", content: "Discount Recommendations — ROOH ERP" },
      {
        property: "og:description",
        content: "Student fee discount recommendations for ROOH School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <DiscountAssignPage recommendation />,
});
