import { createFileRoute } from "@tanstack/react-router";
import { DealPage } from "@/components/app/ops-trade-ui";

export const Route = createFileRoute("/staff/ops/purchase")({
  head: () => ({
    meta: [{ title: "Product Purchase — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <DealPage kind="Purchase" />,
});
