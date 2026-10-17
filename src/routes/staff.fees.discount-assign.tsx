import { createFileRoute } from "@tanstack/react-router";
import { DiscountAssignPage } from "@/components/app/discount-recommendation-ui";
export const Route = createFileRoute("/staff/fees/discount-assign")({
  head: () => ({ meta: [{ title: "Discount Assign — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: DiscountAssignPage,
});
