import { createFileRoute } from "@tanstack/react-router";
import { DealListPage } from "@/components/app/ops-trade-ui";

export const Route = createFileRoute("/staff/ops/purchases")({
  head: () => ({
    meta: [{ title: "Purchase History — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <DealListPage kind="Purchase" mode="list" />,
});
