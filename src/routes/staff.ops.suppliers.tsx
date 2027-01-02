import { createFileRoute } from "@tanstack/react-router";
import { SuppliersPage } from "@/components/app/ops-catalog-ui";

export const Route = createFileRoute("/staff/ops/suppliers")({
  head: () => ({
    meta: [{ title: "Suppliers — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <SuppliersPage />,
});
