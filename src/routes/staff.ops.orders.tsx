import { createFileRoute } from "@tanstack/react-router";
import { OrderListPage } from "@/components/app/ops-order-ui";

export const Route = createFileRoute("/staff/ops/orders")({
  head: () => ({
    meta: [{ title: "Order List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <OrderListPage />,
});
