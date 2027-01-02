import { createFileRoute } from "@tanstack/react-router";
import { DealListPage } from "@/components/app/ops-trade-ui";

export const Route = createFileRoute("/staff/ops/invoices")({
  head: () => ({ meta: [{ title: "Invoice — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <DealListPage kind="Sale" mode="doc" />,
});
