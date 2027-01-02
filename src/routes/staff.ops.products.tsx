import { createFileRoute } from "@tanstack/react-router";
import { ProductInfoPage } from "@/components/app/ops-catalog-ui";

export const Route = createFileRoute("/staff/ops/products")({
  head: () => ({
    meta: [{ title: "Product Info — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <ProductInfoPage />,
});
