import { createFileRoute } from "@tanstack/react-router";
import { KarzApprovalPage } from "@/components/app/finance-ui";

export const Route = createFileRoute("/staff/finance/karz-approval")({
  head: () => ({
    meta: [{ title: "Karz Approval — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <KarzApprovalPage />,
});
