import { createFileRoute } from "@tanstack/react-router";
import { TransferPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/transfer")({
  head: () => ({
    meta: [{ title: "Amount Transfer — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <TransferPage />,
});
