import { createFileRoute } from "@tanstack/react-router";
import { StoreProductsPage } from "@/components/app/ops-ui";

export const Route = createFileRoute("/staff/ops/stock")({
  head: () => ({
    meta: [{ title: "Store Products — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <StoreProductsPage />,
});
