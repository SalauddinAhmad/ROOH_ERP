import { createFileRoute } from "@tanstack/react-router";
import { StoreProductsPage } from "@/components/app/ops-catalog-ui";

export const Route = createFileRoute("/staff/ops/stock")({
  head: () => ({
    meta: [{ title: "Store Products — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <StoreProductsPage />,
});
