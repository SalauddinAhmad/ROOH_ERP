import { createFileRoute } from "@tanstack/react-router";
import { GenerateOrderPage } from "@/components/app/ops-order-ui";

export const Route = createFileRoute("/staff/ops/order")({
  head: () => ({
    meta: [{ title: "Generate Order — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <GenerateOrderPage />,
});
