import { createFileRoute } from "@tanstack/react-router";
import { DealListPage } from "@/components/app/ops-trade-ui";

export const Route = createFileRoute("/staff/ops/billing")({
  head: () => ({ meta: [{ title: "Billing — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: () => <DealListPage kind="Purchase" mode="bill" />,
});
