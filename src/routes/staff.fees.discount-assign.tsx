import { createFileRoute } from "@tanstack/react-router";
import { DiscountAssignPage } from "@/components/app/discount-recommendation-ui";
export const Route = createFileRoute("/staff/fees/discount-assign")({
  head: () => ({
    meta: [
      { title: "Discount Assign — ROOH ERP" },
      {
        name: "description",
        content: "Discount Assign in the ROOH International School workspace.",
      },
      { property: "og:title", content: "Discount Assign — ROOH ERP" },
      {
        property: "og:description",
        content: "Discount Assign in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DiscountAssignPage,
});
