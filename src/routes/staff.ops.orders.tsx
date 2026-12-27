import { createFileRoute } from "@tanstack/react-router";
import { OrderListPage } from "@/components/app/ops-ui";

export const Route = createFileRoute("/staff/ops/orders")({
  head: () => ({
    meta: [{ title: "Order List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <OrderListPage />,
});
