import { createFileRoute } from "@tanstack/react-router";
import { PettyCashPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/petty-cash")({
  head: () => ({
    meta: [{ title: "Petty Cash Settlement — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <PettyCashPage />,
});
