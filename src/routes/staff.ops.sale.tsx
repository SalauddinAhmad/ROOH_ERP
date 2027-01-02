import { createFileRoute } from "@tanstack/react-router";
import { DealPage } from "@/components/app/ops-trade-ui";

export const Route = createFileRoute("/staff/ops/sale")({
  head: () => ({
    meta: [{ title: "Product Sale — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <DealPage kind="Sale" />,
});
