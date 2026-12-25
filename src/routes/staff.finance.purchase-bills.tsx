import { createFileRoute } from "@tanstack/react-router";
import { PurchaseBillPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/purchase-bills")({
  head: () => ({
    meta: [{ title: "Purchase Bill — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <PurchaseBillPage />,
});
